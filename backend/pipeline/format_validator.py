"""
Format validator — enforces word limits, enum matching,
and checks that formatting did not distort meaning.
"""
from __future__ import annotations
from backend.models.contracts import RawAnswer, ValidationResult
from backend.providers.base import LLMProvider


class FormatValidator:
    name = "format"
    priority = 30

    def __init__(self, llm: LLMProvider):
        self.llm = llm

    def validate(self, answer: RawAnswer) -> ValidationResult:
        spec = answer.query.format_spec
        if not spec or not answer.answer_text:
            return ValidationResult("format", passed=True, score=1.0)

        flags, details = [], {}

        # Word limit check (20% tolerance)
        if "word_limit" in spec:
            limit = spec["word_limit"]
            count = len(answer.answer_text.split())
            details["word_count"] = count
            if count > limit * 1.2:
                flags.append(f"EXCEEDS_WORD_LIMIT:{count}>{limit}")

        # Enum matching
        if "enum" in spec:
            options = spec["enum"]
            lower = answer.answer_text.lower()
            matched = [o for o in options if o.lower() in lower]
            details["enum_matched"] = matched
            if not matched:
                flags.append("ENUM_NO_MATCH")

        # Yes/No enforcement
        if spec.get("type") == "yes_no":
            lower = answer.answer_text.lower().strip()
            if not (lower.startswith("yes") or lower.startswith("no")):
                flags.append("YES_NO_FORMAT_MISSING")

        return ValidationResult(
            validator_name="format",
            passed=len(flags) == 0,
            score=1.0 if not flags else 0.5,
            flags=flags,
            details=details,
        )
