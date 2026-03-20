"""Validator chain — runs multiple validators in priority order."""
from __future__ import annotations
from backend.models.contracts import RawAnswer, ValidatedAnswer, ValidationResult


class PassthroughValidator:
    name = "passthrough"
    priority = 99

    def validate(self, answer: RawAnswer) -> ValidationResult:
        return ValidationResult(
            validator_name="passthrough",
            passed=True,
            score=1.0,
            details={"note": "passthrough — no validation"},
        )


class ValidationChain:
    def __init__(self, validators: list):
        self.validators = sorted(validators, key=lambda v: getattr(v, "priority", 99))

    def run(self, raw_answer: RawAnswer) -> ValidatedAnswer:
        results = []
        for validator in self.validators:
            result = validator.validate(raw_answer)
            results.append(result)
        return ValidatedAnswer(raw_answer=raw_answer, validations=results)
