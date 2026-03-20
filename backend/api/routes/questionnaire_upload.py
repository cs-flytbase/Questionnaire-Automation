"""
Questionnaire upload route — parse a file and create a questionnaire with questions.
"""
from __future__ import annotations
import uuid
from typing import Optional

from fastapi import APIRouter, UploadFile, File, Form, HTTPException, Depends
from sqlalchemy import text

from backend.db.session import get_session
from backend.api.dependencies import require_reviewer_or_admin

router = APIRouter(prefix="/api/questionnaires", tags=["questionnaire-upload"])


@router.post("/upload", status_code=201)
async def upload_questionnaire(
    file: UploadFile = File(...),
    title: Optional[str] = Form(None),
    current_user: dict = Depends(require_reviewer_or_admin),
):
    """Upload an Excel / CSV / PDF / Word file and create a questionnaire."""
    content = await file.read()
    filename = file.filename or "upload"
    ext = filename.rsplit(".", 1)[-1].lower() if "." in filename else "xlsx"
    q_title = title or filename

    # Extract questions from file
    try:
        from backend.parsers.question_extractor import extract_questions
        questions = extract_questions(content, ext)
    except Exception as e:
        raise HTTPException(400, f"Could not parse file: {e}")

    if not questions:
        raise HTTPException(400, "No questions found in the uploaded file")

    questionnaire_id = str(uuid.uuid4())

    with get_session() as session:
        # Create questionnaire
        session.execute(text("""
            INSERT INTO questionnaires (id, title, status, assigned_to)
            VALUES (:id, :title, 'not_started', :uid)
        """), {"id": questionnaire_id, "title": q_title, "uid": current_user["id"]})

        # Create questions
        for idx, q_text in enumerate(questions):
            session.execute(text("""
                INSERT INTO questions (id, questionnaire_id, question_text, order_index)
                VALUES (:id, :qid, :text, :idx)
            """), {
                "id": str(uuid.uuid4()),
                "qid": questionnaire_id,
                "text": q_text,
                "idx": idx,
            })

    return {
        "questionnaire_id": questionnaire_id,
        "title": q_title,
        "question_count": len(questions),
        "status": "not_started",
    }


@router.get("/")
def list_questionnaires():
    with get_session() as session:
        rows = session.execute(text("""
            SELECT q.id, q.title, q.status, q.created_at,
                   COUNT(qs.id) AS question_count
            FROM questionnaires q
            LEFT JOIN questions qs ON qs.questionnaire_id = q.id
            GROUP BY q.id, q.title, q.status, q.created_at
            ORDER BY q.created_at DESC
        """)).fetchall()
    return [
        {
            "id": r.id,
            "title": r.title,
            "status": r.status,
            "question_count": r.question_count,
            "created_at": r.created_at.isoformat() if r.created_at else None,
        }
        for r in rows
    ]


@router.get("/{questionnaire_id}")
def get_questionnaire(questionnaire_id: str):
    with get_session() as session:
        q = session.execute(text("""
            SELECT id, title, status, context_profile, created_at
            FROM questionnaires WHERE id = :id
        """), {"id": questionnaire_id}).fetchone()

        if not q:
            raise HTTPException(404, "Questionnaire not found")

        questions = session.execute(text("""
            SELECT qs.id, qs.question_text, qs.order_index,
                   a.id AS answer_id, a.answer_text, a.status AS answer_status,
                   a.confidence_tier, a.confidence_score, a.sources, a.missing_knowledge
            FROM questions qs
            LEFT JOIN answers a ON a.question_id = qs.id
            WHERE qs.questionnaire_id = :qid
            ORDER BY qs.order_index
        """), {"qid": questionnaire_id}).fetchall()

    return {
        "id": q.id,
        "title": q.title,
        "status": q.status,
        "created_at": q.created_at.isoformat() if q.created_at else None,
        "questions": [
            {
                "id": r.id,
                "question_text": r.question_text,
                "order_index": r.order_index,
                "answer": {
                    "id": r.answer_id,
                    "answer_text": r.answer_text,
                    "status": r.answer_status,
                    "confidence_tier": r.confidence_tier,
                    "confidence_score": r.confidence_score,
                    "sources": r.sources or [],
                    "missing_knowledge": r.missing_knowledge,
                } if r.answer_id else None,
            }
            for r in questions
        ],
    }


@router.patch("/{questionnaire_id}/answers/{answer_id}")
def update_answer(
    questionnaire_id: str,
    answer_id: str,
    body: dict,
    current_user: dict = Depends(require_reviewer_or_admin),
):
    """Edit answer text or change status."""
    sets = []
    params: dict = {"id": answer_id, "uid": current_user["id"]}

    if "answer_text" in body:
        sets.append("answer_text = :text")
        params["text"] = body["answer_text"]
    if "status" in body:
        valid_statuses = ("not_reviewed", "approved", "flagged", "needs_info")
        if body["status"] not in valid_statuses:
            raise HTTPException(400, f"Invalid status. Must be one of {valid_statuses}")
        sets.append("status = :status")
        params["status"] = body["status"]

    if not sets:
        raise HTTPException(400, "Nothing to update")

    sets.extend(["last_edited_by = :uid", "updated_at = now()"])

    with get_session() as session:
        session.execute(
            text(f"UPDATE answers SET {', '.join(sets)} WHERE id = :id"),
            params,
        )
    return {"answer_id": answer_id, "updated": True}
