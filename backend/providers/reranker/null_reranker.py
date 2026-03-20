"""Pass-through reranker — used when reranking is disabled in config."""
from backend.providers.base import RerankerProvider


class NullReranker(RerankerProvider):
    def rerank(self, query: str, chunks: list, min_score: float = 0.0) -> list:
        return chunks
