"""Answer routes — reject, promote to canonical, update status."""
from __future__ import annotations
from fastapi import APIRouter, Request, HTTPException
from sqlalchemy import text
from backend.db.session import get_session
from backend.api.schemas import RejectAnswerRequest

router = APIRouter(prefix="/api/answers", tags=["answers"])


def _get_answer_row(answer_id: str):
    with get_session() as session:
        row = session.execute(text("""
            SELECT a.id, a.answer_text, a.question_id,
                   q.question_text
            FROM answers a
            JOIN questions q ON q.id = a.question_id
            WHERE a.id = :aid
        """), {"aid": answer_id}).fetchone()
    return row


@router.post("/{answer_id}/reject")
def reject_answer(answer_id: str, body: RejectAnswerRequest, request: Request):
    row = _get_answer_row(answer_id)
    if not row:
        raise HTTPException(404, "Answer not found")

    with get_session() as session:
        session.execute(text("""
            UPDATE answers SET status = 'flagged', updated_at = now()
            WHERE id = :aid
        """), {"aid": answer_id})

    # Store in rejection memory if enabled
    if rejection_store := getattr(request.app.state, "rejection_store", None):
        rejection_store.store(
            question_text=row.question_text,
            bad_answer=row.answer_text or "",
            reason=body.reason,
            rejection_type=body.rejection_type,
        )

    from backend.events import emit
    emit("answer.rejected", {"question_id": row.question_id, "reason": body.reason})
    return {"answer_id": answer_id, "status": "rejected"}


@router.post("/{answer_id}/approve")
def approve_answer(answer_id: str):
    row = _get_answer_row(answer_id)
    if not row:
        raise HTTPException(404, "Answer not found")
    with get_session() as session:
        session.execute(text("""
            UPDATE answers SET status = 'approved', updated_at = now()
            WHERE id = :aid
        """), {"aid": answer_id})
    return {"answer_id": answer_id, "status": "approved"}


@router.post("/{answer_id}/promote")
def promote_answer(answer_id: str, request: Request):
    """Promote an approved answer to the canonical store."""
    row = _get_answer_row(answer_id)
    if not row:
        raise HTTPException(404, "Answer not found")

    if cache := getattr(request.app.state, "cache", None):
        with get_session() as session:
            sources = session.execute(text("""
                SELECT sources FROM answers WHERE id = :aid
            """), {"aid": answer_id}).scalar()

        import json
        source_docs = []
        if sources:
            try:
                source_docs = [s.get("document_id") for s in json.loads(sources) if s.get("document_id")]
            except Exception:
                pass

        cache.store(
            question_text=row.question_text,
            answer_text=row.answer_text or "",
            source_doc_ids=source_docs,
            confidence=0.9,
        )

    return {"answer_id": answer_id, "status": "promoted"}


@router.patch("/{answer_id}")
def edit_answer(answer_id: str, body: dict):
    """Edit the answer text or status directly."""
    sets = []
    params: dict = {"aid": answer_id}
    if "answer_text" in body:
        sets.append("answer_text = :text")
        params["text"] = body["answer_text"]
    if "status" in body:
        sets.append("status = :status")
        params["status"] = body["status"]
    if not sets:
        raise HTTPException(400, "Nothing to update")
    sets.append("updated_at = now()")
    with get_session() as session:
        session.execute(
            text(f"UPDATE answers SET {', '.join(sets)} WHERE id = :aid"),
            params,
        )
    return {"answer_id": answer_id, "updated": True}
