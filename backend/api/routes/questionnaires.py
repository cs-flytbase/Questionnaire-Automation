"""Questionnaire routes — run pipeline, stream answers via SSE."""
from __future__ import annotations
import asyncio
import json
from fastapi import APIRouter, Request
from fastapi.responses import StreamingResponse
from sqlalchemy import text

from backend.models.contracts import Query
from backend.db.session import get_session
from backend.api.schemas import RunQuestionnaireRequest, AnswerResponse

router = APIRouter(prefix="/api/questionnaires", tags=["questionnaires"])


def _chunk_to_dict(c) -> dict:
    return {
        "chunk_id": c.chunk_id,
        "document_id": c.document_id,
        "document_title": c.document_title,
        "score": c.score,
        "text": c.text[:300],
    }


def _validation_to_dict(v) -> dict:
    return {
        "validator": v.validator_name,
        "passed": v.passed,
        "score": v.score,
        "flags": v.flags,
    }


def _get_questions(questionnaire_id: str) -> list:
    with get_session() as session:
        rows = session.execute(text("""
            SELECT id, question_text, order_index
            FROM questions
            WHERE questionnaire_id = :qid
            ORDER BY order_index
        """), {"qid": questionnaire_id}).fetchall()
    return rows


def _persist_answer(questionnaire_id: str, final) -> str:
    """Upsert answer to DB, return answer id."""
    import uuid
    answer_id = str(uuid.uuid4())
    sources = [_chunk_to_dict(c) for c in final.source_chunks]

    with get_session() as session:
        session.execute(text("""
            INSERT INTO answers
            (id, question_id, answer_text, status, confidence_tier,
             missing_knowledge, sources)
            VALUES (:id, :qid, :text, 'not_reviewed', :tier, :missing, CAST(:sources AS jsonb))
            ON CONFLICT (question_id) DO UPDATE
            SET answer_text = EXCLUDED.answer_text,
                confidence_tier = EXCLUDED.confidence_tier,
                missing_knowledge = EXCLUDED.missing_knowledge,
                sources = EXCLUDED.sources,
                status = 'not_reviewed',
                updated_at = now()
        """), {
            "id": answer_id,
            "qid": final.question_id,
            "text": final.formatted_text or None,
            "tier": final.confidence_tier,
            "missing": "No supporting content found" if final.confidence_tier == "UNANSWERABLE" else None,
            "sources": json.dumps(sources),
        })
    return answer_id


@router.post("/{questionnaire_id}/run")
async def run_questionnaire(
    questionnaire_id: str,
    body: RunQuestionnaireRequest,
    request: Request,
):
    """Trigger pipeline for all questions — returns streaming SSE."""
    orchestrator = request.app.state.orchestrator
    if not orchestrator:
        return {"error": "Pipeline not available — check OPENAI_API_KEY"}

    questions = _get_questions(questionnaire_id)
    if not questions:
        return {"error": "No questions found", "questionnaire_id": questionnaire_id}

    context = {}
    if body.context_profile:
        cp = body.context_profile
        context = {
            "deployment": cp.deployment,
            "region": cp.region,
            "cloud_provider": cp.cloud_provider,
            "hard_constraints": cp.hard_constraints,
            "soft_preferences": cp.soft_preferences,
        }

    async def event_generator():
        loop = asyncio.get_event_loop()
        for q in questions:
            query = Query(
                question_id=str(q.id),
                question_text=q.question_text,
                context=context,
            )
            # Run sync pipeline in thread pool to avoid blocking event loop
            final = await loop.run_in_executor(None, orchestrator.run, query)
            _persist_answer(questionnaire_id, final)

            payload = {
                "question_id": final.question_id,
                "answer_text": final.formatted_text,
                "confidence_tier": final.confidence_tier,
                "confidence": final.confidence,
                "cache_hit": final.cache_hit,
                "sources": [_chunk_to_dict(c) for c in final.source_chunks[:3]],
                "signal_breakdown": final.signal_breakdown,
            }
            yield f"data: {json.dumps(payload)}\n\n"
            await asyncio.sleep(0)

        yield 'data: {"done": true}\n\n'

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


@router.get("/{questionnaire_id}/stream")
async def stream_questionnaire(questionnaire_id: str, request: Request):
    """GET-based SSE stream (for EventSource API in browser)."""
    orchestrator = request.app.state.orchestrator
    questions = _get_questions(questionnaire_id)

    async def event_generator():
        loop = asyncio.get_event_loop()
        for q in questions:
            query = Query(
                question_id=str(q.id),
                question_text=q.question_text,
            )
            final = await loop.run_in_executor(None, orchestrator.run, query)
            _persist_answer(questionnaire_id, final)

            payload = {
                "question_id": final.question_id,
                "answer_text": final.formatted_text,
                "confidence_tier": final.confidence_tier,
                "confidence": final.confidence,
                "cache_hit": final.cache_hit,
                "sources": [_chunk_to_dict(c) for c in final.source_chunks[:3]],
            }
            yield f"data: {json.dumps(payload)}\n\n"
            await asyncio.sleep(0)

        yield 'data: {"done": true}\n\n'

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )
