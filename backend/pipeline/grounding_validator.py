"""
Grounding validator — verifies each sentence in the answer is
supported by at least one source chunk via embedding cosine similarity.
"""
from __future__ import annotations
import math
import re
from backend.models.contracts import RawAnswer, ValidationResult
from backend.providers.base import EmbeddingProvider


def _split_sentences(text: str) -> list[str]:
    return [s.strip() for s in re.split(r"(?<=[.!?])\s+", text) if len(s.strip()) > 10]


def _cosine(a: list[float], b: list[float]) -> float:
    dot = sum(x * y for x, y in zip(a, b))
    na = math.sqrt(sum(x * x for x in a))
    nb = math.sqrt(sum(x * x for x in b))
    return dot / (na * nb) if na and nb else 0.0


class GroundingValidator:
    name = "grounding"
    priority = 10

    def __init__(self, embedder: EmbeddingProvider):
        self.embedder = embedder

    def validate(self, answer: RawAnswer) -> ValidationResult:
        from backend.config import load_config
        cfg = load_config().get("validators", {}).get("grounding", {})
        min_score = cfg.get("min_grounding_score", 0.5)

        if not answer.answer_text or not answer.source_chunks:
            return ValidationResult(
                "grounding", passed=True, score=1.0,
                details={"note": "skipped — no text or chunks"},
            )

        sentences = _split_sentences(answer.answer_text)
        if not sentences:
            return ValidationResult("grounding", passed=True, score=1.0)

        sentence_vecs = self.embedder.embed(sentences)
        chunk_vecs = self.embedder.embed([c.text for c in answer.source_chunks])

        grounded, ungrounded = [], []
        for sent, svec in zip(sentences, sentence_vecs):
            best = max(_cosine(svec, cv) for cv in chunk_vecs)
            (grounded if best >= min_score else ungrounded).append(sent)

        score = len(grounded) / len(sentences)
        passed = score >= min_score

        return ValidationResult(
            validator_name="grounding",
            passed=passed,
            score=round(score, 3),
            flags=(
                ["PARTIALLY_GROUNDED"] if (ungrounded and passed)
                else (["UNGROUNDED"] if not passed else [])
            ),
            details={"grounded": len(grounded), "ungrounded": ungrounded},
        )
