"""
Hybrid retriever: vector search + BM25 + Reciprocal Rank Fusion.
BM25 catches exact term matches (ISO 27001, SAML, SOC 2).
Vector catches semantic matches.
"""
from __future__ import annotations
import os
from typing import Optional

from sqlalchemy import text

from backend.models.contracts import Query, RankedChunk, RetrievalResult
from backend.providers.base import EmbeddingProvider
from backend.db.session import get_session
from backend.config import load_config


class HybridRetriever:
    def __init__(self, embedding_provider: EmbeddingProvider,
                 bm25_index=None):
        self.embedder = embedding_provider
        self.bm25 = bm25_index          # set at startup via build_bm25_index()
        self._bm25_chunks: list[dict] = []   # parallel list to bm25 corpus

    def run(self, query: Query) -> RetrievalResult:
        cfg = load_config()["retrieval"]
        top_k = cfg.get("top_k", 8)
        rrf_k = cfg.get("rrf_k", 60)
        bm25_enabled = load_config()["feature_flags"].get("bm25_retrieval", False)

        vec_chunks = self._vector_search(query, top_k * 2)

        bm25_chunks = []
        if bm25_enabled and self.bm25:
            bm25_chunks = self._bm25_search(query, top_k * 2)

        if bm25_chunks:
            chunks = self._rrf_merge(vec_chunks, bm25_chunks, rrf_k, top_k)
        else:
            chunks = vec_chunks[:top_k]

        return RetrievalResult(query=query, chunks=chunks)

    def _vector_search(self, query: Query, limit: int) -> list[RankedChunk]:
        vec = self.embedder.embed_one(query.question_text)
        vec_str = "[" + ",".join(str(x) for x in vec) + "]"

        with get_session() as session:
            rows = session.execute(text("""
                SELECT
                    c.id,
                    c.document_id,
                    d.title AS document_title,
                    c.text AS chunk_text,
                    d.trust_tier,
                    1 - (c.embedding <=> CAST(:vec AS vector)) AS score
                FROM chunks c
                JOIN documents d ON d.id = c.document_id
                WHERE d.status = 'approved' AND d.is_synced = true
                ORDER BY c.embedding <=> CAST(:vec AS vector)
                LIMIT :lim
            """), {"vec": vec_str, "lim": limit}).fetchall()

        return [
            RankedChunk(
                chunk_id=str(r.id),
                document_id=str(r.document_id),
                document_title=r.document_title,
                text=r.chunk_text,
                score=round(float(r.score), 4),
                trust_tier=r.trust_tier or 3,
            )
            for r in rows
        ]

    def _bm25_search(self, query: Query, limit: int) -> list[RankedChunk]:
        tokens = query.question_text.lower().split()
        scores = self.bm25.get_scores(tokens)
        top_indices = sorted(range(len(scores)), key=lambda i: scores[i], reverse=True)[:limit]
        result = []
        for idx in top_indices:
            if scores[idx] > 0 and idx < len(self._bm25_chunks):
                meta = self._bm25_chunks[idx]
                result.append(RankedChunk(
                    chunk_id=meta["chunk_id"],
                    document_id=meta["document_id"],
                    document_title=meta["document_title"],
                    text=meta["text"],
                    score=round(float(scores[idx]), 4),
                    trust_tier=meta.get("trust_tier", 3),
                ))
        return result

    def _rrf_merge(self, list1: list[RankedChunk], list2: list[RankedChunk],
                   k: int, top_n: int) -> list[RankedChunk]:
        scores: dict[str, float] = {}
        for rank, chunk in enumerate(list1):
            scores[chunk.chunk_id] = scores.get(chunk.chunk_id, 0) + 1 / (k + rank + 1)
        for rank, chunk in enumerate(list2):
            scores[chunk.chunk_id] = scores.get(chunk.chunk_id, 0) + 1 / (k + rank + 1)

        all_chunks = {c.chunk_id: c for c in list1 + list2}
        ranked = sorted(scores.items(), key=lambda x: x[1], reverse=True)

        result = []
        for cid, score in ranked[:top_n]:
            chunk = all_chunks[cid]
            chunk.score = round(score, 4)
            result.append(chunk)
        return result

    def load_bm25_index(self):
        """Build BM25 index from all approved chunks in DB. Call at app startup."""
        try:
            from rank_bm25 import BM25Okapi
        except ImportError:
            return  # rank-bm25 not installed

        with get_session() as session:
            rows = session.execute(text("""
                SELECT c.id, c.document_id, d.title, c.text AS chunk_text, d.trust_tier
                FROM chunks c
                JOIN documents d ON d.id = c.document_id
                WHERE d.status = 'approved' AND d.is_synced = true
            """)).fetchall()

        if not rows:
            return

        corpus = [r.chunk_text.lower().split() for r in rows]
        self._bm25_chunks = [
            {
                "chunk_id": str(r.id),
                "document_id": str(r.document_id),
                "document_title": r.title,
                "text": r.chunk_text,
                "trust_tier": r.trust_tier or 3,
            }
            for r in rows
        ]
        self.bm25 = BM25Okapi(corpus)
