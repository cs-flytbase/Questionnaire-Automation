"""
Composite confidence scorer — combines 4 weighted signals:
  1. retrieval_strength  (avg score of top-3 re-ranked chunks)
  2. source_agreement    (fraction of chunks above threshold)
  3. llm_self_eval       (LLM-reported confidence from RawAnswer)
  4. grounding           (GroundingValidator score)
"""
from __future__ import annotations
from backend.models.contracts import ValidatedAnswer, ScoredAnswer
from backend.config import load_config


class CompositeConfidenceScorer:
    def run(self, answer: ValidatedAnswer) -> ScoredAnswer:
        cfg = load_config()["confidence"]
        thresholds = cfg["thresholds"]
        weights = cfg.get("signals", {})
        raw = answer.raw_answer

        if raw.metadata.get("unanswerable") or not raw.source_chunks:
            return ScoredAnswer(
                validated_answer=answer,
                confidence=0.0,
                confidence_tier="UNANSWERABLE",
            )

        # Signal 1: retrieval strength (avg top-3)
        top3 = raw.source_chunks[:3]
        s_retrieval = sum(c.score for c in top3) / len(top3)

        # Signal 2: source agreement (fraction > 0.6)
        s_agreement = sum(1 for c in raw.source_chunks if c.score > 0.6)
        s_agreement = min(s_agreement / max(len(raw.source_chunks), 1), 1.0)

        # Signal 3: LLM self-eval
        s_self = raw.llm_self_confidence or 0.5

        # Signal 4: grounding score
        grounding_v = next(
            (v for v in answer.validations if v.validator_name == "grounding"), None
        )
        s_grounding = grounding_v.score if (grounding_v and grounding_v.score is not None) else 1.0

        w1 = weights.get("retrieval_strength", {}).get("weight", 0.30)
        w2 = weights.get("source_agreement", {}).get("weight", 0.25)
        w3 = weights.get("llm_self_eval", {}).get("weight", 0.25)
        w4 = weights.get("grounding", {}).get("weight", 0.20)
        total_w = w1 + w2 + w3 + w4

        confidence = round(
            (w1 * s_retrieval + w2 * s_agreement + w3 * s_self + w4 * s_grounding) / total_w,
            4,
        )

        if confidence >= thresholds["high"]:
            tier = "HIGH"
        elif confidence >= thresholds["medium"]:
            tier = "MEDIUM"
        elif confidence >= thresholds["low"]:
            tier = "LOW"
        else:
            tier = "UNANSWERABLE"

        return ScoredAnswer(
            validated_answer=answer,
            confidence=confidence,
            confidence_tier=tier,
            signal_breakdown={
                "retrieval": round(s_retrieval, 4),
                "agreement": round(s_agreement, 4),
                "self_eval": round(s_self, 4),
                "grounding": round(s_grounding, 4),
            },
        )
