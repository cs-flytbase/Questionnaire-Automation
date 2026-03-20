"""Basic formatter — converts ScoredAnswer to FinalAnswer."""
from __future__ import annotations
from backend.models.contracts import ScoredAnswer, FinalAnswer


class BasicFormatter:
    def run(self, scored: ScoredAnswer) -> FinalAnswer:
        raw = scored.validated_answer.raw_answer
        text = raw.answer_text

        if scored.confidence_tier == "UNANSWERABLE" or not text:
            text = ""

        return FinalAnswer(
            question_id=raw.query.question_id,
            question_text=raw.query.question_text,
            formatted_text=text,
            confidence=scored.confidence,
            confidence_tier=scored.confidence_tier,
            source_chunks=raw.source_chunks,
            validations=scored.validated_answer.validations,
            signal_breakdown=scored.signal_breakdown,
        )
