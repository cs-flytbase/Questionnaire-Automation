"""Pydantic request/response schemas for the API."""
from __future__ import annotations
from pydantic import BaseModel
from typing import Optional, Any


class ContextProfile(BaseModel):
    deployment: Optional[str] = None
    region: Optional[str] = None
    cloud_provider: Optional[str] = None
    hard_constraints: list[str] = []
    soft_preferences: list[str] = []


class RunQuestionnaireRequest(BaseModel):
    context_profile: Optional[ContextProfile] = None


class AnswerResponse(BaseModel):
    question_id: str
    question_text: str
    answer_text: str
    confidence: float
    confidence_tier: str   # HIGH | MEDIUM | LOW | UNANSWERABLE
    sources: list[dict]
    validations: list[dict]
    signal_breakdown: dict[str, float]
    cache_hit: bool = False


class RejectAnswerRequest(BaseModel):
    reason: str = ""
    rejection_type: str = "unknown"   # hallucination|wrong_context|outdated|missing_qualifier


class GapResponse(BaseModel):
    id: str
    question_text: str
    questionnaire_id: Optional[str]
    detected_at: Optional[str]
    resolved: bool
