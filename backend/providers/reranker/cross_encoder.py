"""Cross-encoder re-ranker using sentence-transformers."""
from __future__ import annotations
from backend.models.contracts import RankedChunk
from backend.providers.base import RerankerProvider


class CrossEncoderReranker(RerankerProvider):
    MODEL = "cross-encoder/ms-marco-MiniLM-L-6-v2"

    def __init__(self):
        from sentence_transformers import CrossEncoder
        self.model = CrossEncoder(self.MODEL)

    def rerank(self, query: str, chunks: list[RankedChunk],
               min_score: float = 0.4) -> list[RankedChunk]:
        if not chunks:
            return []
        pairs = [(query, c.text) for c in chunks]
        scores = self.model.predict(pairs)
        reranked = sorted(zip(chunks, scores), key=lambda x: x[1], reverse=True)

        result = []
        for chunk, score in reranked:
            trust_weight = 1.0 - (chunk.trust_tier - 1) * 0.1
            weighted = float(score) * trust_weight
            if weighted >= min_score:
                chunk.score = round(weighted, 4)
                result.append(chunk)
        return result
