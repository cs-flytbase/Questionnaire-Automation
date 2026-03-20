"""Pipeline data contracts — all dataclasses that flow between pipeline stages."""
from __future__ import annotations
from dataclasses import dataclass, field
from typing import Any, Optional


# ─── Retrieval ───────────────────────────────────────────────────────────────

@dataclass
class Query:
    question_id: str
    question_text: str
    question_type: str = "open"          # open | yes_no | multiple_choice
    format_spec: dict[str, Any] = field(default_factory=dict)
    context: dict[str, Any] = field(default_factory=dict)
    metadata: dict[str, Any] = field(default_factory=dict)


@dataclass
class RankedChunk:
    chunk_id: str
    document_id: str
    document_title: str
    text: str
    score: float
    trust_tier: int = 3
    page_number: Optional[int] = None
    metadata: dict[str, Any] = field(default_factory=dict)


@dataclass
class RetrievalResult:
    query: Query
    chunks: list[RankedChunk]
    metadata: dict[str, Any] = field(default_factory=dict)


# ─── Generation ──────────────────────────────────────────────────────────────

@dataclass
class RawAnswer:
    query: Query
    answer_text: str
    source_chunks: list[RankedChunk]
    llm_self_confidence: Optional[float] = None   # 0-1 from LLM self-eval
    metadata: dict[str, Any] = field(default_factory=dict)


# ─── Validation ──────────────────────────────────────────────────────────────

@dataclass
class ValidationResult:
    validator_name: str
    passed: bool
    score: float = 1.0
    flags: list[str] = field(default_factory=list)
    details: dict[str, Any] = field(default_factory=dict)


@dataclass
class ValidatedAnswer:
    raw_answer: RawAnswer
    validations: list[ValidationResult]
    metadata: dict[str, Any] = field(default_factory=dict)


# ─── Scoring ─────────────────────────────────────────────────────────────────

@dataclass
class ScoredAnswer:
    validated_answer: ValidatedAnswer
    confidence: float
    confidence_tier: str                 # HIGH | MEDIUM | LOW | UNANSWERABLE
    signal_breakdown: dict[str, float] = field(default_factory=dict)
    metadata: dict[str, Any] = field(default_factory=dict)


# ─── Final output ────────────────────────────────────────────────────────────

@dataclass
class FinalAnswer:
    question_id: str
    question_text: str
    formatted_text: str
    confidence: float
    confidence_tier: str
    source_chunks: list[RankedChunk]
    validations: list[ValidationResult]
    signal_breakdown: dict[str, float] = field(default_factory=dict)
    # V2 additions
    cache_hit: bool = False
    cache_id: Optional[str] = None
    decomposed: bool = False
    sub_answers: list["SubAnswer"] = field(default_factory=list)
    metadata: dict[str, Any] = field(default_factory=dict)


# ─── Decomposer (V2) ─────────────────────────────────────────────────────────

@dataclass
class SubQuestion:
    sub_id: str
    parent_question_id: str
    question_text: str
    field_name: str
    metadata: dict[str, Any] = field(default_factory=dict)


@dataclass
class SubAnswer:
    sub_question: SubQuestion
    answer_text: str
    source_chunks: list[RankedChunk]
    confidence: float
    metadata: dict[str, Any] = field(default_factory=dict)


@dataclass
class DecomposedQuestion:
    original_query: Query
    sub_questions: list[SubQuestion]
    metadata: dict[str, Any] = field(default_factory=dict)


# ─── Cache ───────────────────────────────────────────────────────────────────

@dataclass
class CacheResult:
    hit: bool
    cached_answer: Optional[str] = None
    matched_question: Optional[str] = None
    similarity: float = 0.0
    cache_id: Optional[str] = None
    metadata: dict[str, Any] = field(default_factory=dict)
