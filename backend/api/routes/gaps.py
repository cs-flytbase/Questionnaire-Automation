"""Knowledge gap routes."""
from __future__ import annotations
from fastapi import APIRouter
from sqlalchemy import text
from backend.db.session import get_session

router = APIRouter(prefix="/api/gaps", tags=["gaps"])


@router.get("/")
def list_gaps(resolved: bool = False):
    with get_session() as session:
        rows = session.execute(text("""
            SELECT id, question_text, missing_knowledge,
                   questionnaire_id, created_at, resolved
            FROM knowledge_gaps
            WHERE resolved = :resolved
            ORDER BY created_at DESC
        """), {"resolved": resolved}).fetchall()
    return [
        {
            "id": str(r.id),
            "question_text": r.question_text,
            "missing_knowledge": r.missing_knowledge,
            "questionnaire_id": str(r.questionnaire_id) if r.questionnaire_id else None,
            "detected_at": r.created_at.isoformat() if r.created_at else None,
            "resolved": r.resolved,
        }
        for r in rows
    ]


@router.post("/{gap_id}/resolve")
def resolve_gap(gap_id: str):
    with get_session() as session:
        session.execute(text("""
            UPDATE knowledge_gaps SET resolved = true WHERE id = :gid
        """), {"gid": gap_id})
    return {"gap_id": gap_id, "resolved": True}
