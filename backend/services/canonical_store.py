"""Read/write canonical answer store."""
from __future__ import annotations
from backend.db.session import get_session
from sqlalchemy import text


class CanonicalStore:
    def get_all(self) -> list[dict]:
        with get_session() as session:
            rows = session.execute(text("""
                SELECT id, question_text, answer_text, confidence,
                       approved_at, use_count, source_doc_ids
                FROM canonical_answers
                ORDER BY approved_at DESC
            """)).fetchall()
        return [
            {
                "id": str(r.id),
                "question_text": r.question_text,
                "answer_text": r.answer_text,
                "confidence": r.confidence,
                "approved_at": r.approved_at.isoformat() if r.approved_at else None,
                "use_count": r.use_count,
                "source_doc_ids": r.source_doc_ids or [],
            }
            for r in rows
        ]

    def increment_use_count(self, cache_id: str):
        with get_session() as session:
            session.execute(text("""
                UPDATE canonical_answers
                SET use_count = use_count + 1
                WHERE id = :id::uuid
            """), {"id": cache_id})
