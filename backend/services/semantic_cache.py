"""
Semantic cache — checks canonical_answers table before calling LLM.
Uses cosine similarity (pgvector) + LLM equivalence guard.
"""
from __future__ import annotations
import uuid
from backend.providers.base import EmbeddingProvider, LLMProvider, LLMConfig
from backend.models.contracts import Query, CacheResult
from backend.db.session import get_session
from sqlalchemy import text

SIMILARITY_THRESHOLD = 0.92


class SemanticCache:
    def __init__(self, embedder: EmbeddingProvider, llm: LLMProvider):
        self.embedder = embedder
        self.llm = llm

    def check(self, query: Query) -> CacheResult:
        vec = self.embedder.embed_one(query.question_text)
        vec_str = "[" + ",".join(str(x) for x in vec) + "]"

        with get_session() as session:
            row = session.execute(text("""
                SELECT id, question_text, answer_text,
                       1 - (question_embedding <=> CAST(:v AS vector)) AS sim
                FROM canonical_answers
                WHERE 1 - (question_embedding <=> CAST(:v AS vector)) > :t
                ORDER BY question_embedding <=> CAST(:v AS vector)
                LIMIT 1
            """), {"v": vec_str, "t": SIMILARITY_THRESHOLD}).fetchone()

        if not row:
            return CacheResult(hit=False)

        if not self._are_equivalent(query.question_text, row.question_text):
            return CacheResult(hit=False)

        return CacheResult(
            hit=True,
            cached_answer=row.answer_text,
            matched_question=row.question_text,
            similarity=float(row.sim),
            cache_id=str(row.id),
        )

    def _are_equivalent(self, q1: str, q2: str) -> bool:
        prompt = f"""Question A: {q1}
Question B: {q2}
Are these questions equivalent in ALL material constraints and scope?
Reply with JSON only: {{"equivalent": true}} or {{"equivalent": false}}"""
        cfg = LLMConfig(model="gpt-4o-mini", max_tokens=20, temperature=0)
        try:
            result = self.llm.complete_structured(prompt, {}, cfg)
            return result.get("equivalent", False)
        except Exception:
            return False

    def store(self, question_text: str, answer_text: str,
              source_doc_ids: list[str], confidence: float):
        vec = self.embedder.embed_one(question_text)
        vec_str = "[" + ",".join(str(x) for x in vec) + "]"
        with get_session() as session:
            session.execute(text("""
                INSERT INTO canonical_answers
                (id, question_embedding, question_text, answer_text,
                 source_doc_ids, confidence)
                VALUES (:id, CAST(:v AS vector), :qt, :at, :docs, :conf)
                ON CONFLICT DO NOTHING
            """), {
                "id": str(uuid.uuid4()),
                "v": vec_str,
                "qt": question_text,
                "at": answer_text,
                "docs": source_doc_ids,
                "conf": confidence,
            })
