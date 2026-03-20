"""
Rejection store — saves rejected answers as negative examples
to steer future prompts away from known failure patterns.
"""
from __future__ import annotations
import uuid
from backend.providers.base import EmbeddingProvider
from backend.db.session import get_session
from sqlalchemy import text


class RejectionStore:
    def __init__(self, embedder: EmbeddingProvider):
        self.embedder = embedder

    def store(self, question_text: str, bad_answer: str,
              reason: str, rejection_type: str = "unknown"):
        vec = self.embedder.embed_one(question_text)
        vec_str = "[" + ",".join(str(x) for x in vec) + "]"
        with get_session() as session:
            session.execute(text("""
                INSERT INTO rejected_answers
                (id, question_embedding, question_text, bad_answer_text,
                 rejection_reason, rejection_type)
                VALUES (:id, CAST(:v AS vector), :qt, :ba, :reason, :rtype)
            """), {
                "id": str(uuid.uuid4()),
                "v": vec_str,
                "qt": question_text,
                "ba": bad_answer,
                "reason": reason,
                "rtype": rejection_type,
            })

    def get_negative_examples(self, question_text: str, top_k: int = 3) -> list[dict]:
        vec = self.embedder.embed_one(question_text)
        vec_str = "[" + ",".join(str(x) for x in vec) + "]"
        with get_session() as session:
            rows = session.execute(text("""
                SELECT question_text, bad_answer_text, rejection_reason
                FROM rejected_answers
                WHERE 1 - (question_embedding <=> CAST(:v AS vector)) > 0.8
                ORDER BY question_embedding <=> CAST(:v AS vector)
                LIMIT :k
            """), {"v": vec_str, "k": top_k}).fetchall()
        return [
            {
                "question": r.question_text,
                "bad_answer": r.bad_answer_text,
                "reason": r.rejection_reason,
            }
            for r in rows
        ]
