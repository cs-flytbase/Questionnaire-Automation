"""
V2 Pipeline Orchestrator.

Run order:
  Gate 1: Semantic cache check
  Gate 2: Inject negative memory
  Stage 1: Retrieve (hybrid vector + BM25)
  Stage 2: Re-rank (CrossEncoder or NullReranker)
  Stage 3: Generate (LLM)
  Stage 4: Validate (grounding + format)
  Stage 5: Score (composite 4-signal)
  Stage 6: Format (FinalAnswer)
  Post:   Log knowledge gaps, store to cache
"""
from __future__ import annotations
import uuid
from typing import Optional

from backend.models.contracts import Query, FinalAnswer, CacheResult
from backend.events import emit


class PipelineOrchestrator:
    def __init__(
        self,
        retriever,
        generator,
        validator_chain,
        scorer,
        formatter,
        reranker=None,
        cache=None,
        rejection_store=None,
    ):
        self.retriever = retriever
        self.generator = generator
        self.validator_chain = validator_chain
        self.scorer = scorer
        self.formatter = formatter
        self.reranker = reranker
        self.cache = cache
        self.rejection_store = rejection_store

    def run(self, query: Query) -> FinalAnswer:
        # Gate 1: Semantic cache
        if self.cache:
            cache_result = self.cache.check(query)
            if cache_result.hit:
                emit("cache.hit", {"question_id": query.question_id})
                return self._wrap_cached(query, cache_result)

        # Gate 2: Inject negative memory
        if self.rejection_store:
            negatives = self.rejection_store.get_negative_examples(query.question_text)
            if negatives:
                query.metadata["negative_examples"] = negatives

        # Stage 1: Retrieve
        from backend.config import load_config
        retrieval = self.retriever.run(query)

        # Stage 2: Re-rank
        if self.reranker:
            min_score = load_config()["retrieval"].get("min_rerank_score", 0.4)
            retrieval.chunks = self.reranker.rerank(
                query.question_text, retrieval.chunks, min_score
            )

        # Stage 3: Generate
        raw = self.generator.run(retrieval)
        emit("answer.generated", {"question_id": query.question_id})

        # Log knowledge gaps
        if raw.metadata.get("unanswerable"):
            emit("knowledge_gap.detected", {
                "question_id": query.question_id,
                "question_text": query.question_text,
            })
            self._log_gap(query)

        # Stage 4: Validate
        validated = self.validator_chain.run(raw)

        # Stage 5: Score
        scored = self.scorer.run(validated)

        # Stage 6: Format
        final = self.formatter.run(scored)

        emit("answer.ready", {
            "question_id": query.question_id,
            "tier": final.confidence_tier,
        })
        return final

    def _wrap_cached(self, query: Query, cache_result: CacheResult) -> FinalAnswer:
        return FinalAnswer(
            question_id=query.question_id,
            question_text=query.question_text,
            formatted_text=cache_result.cached_answer or "",
            confidence=0.95,
            confidence_tier="HIGH",
            source_chunks=[],
            validations=[],
            cache_hit=True,
            cache_id=cache_result.cache_id,
        )

    def _log_gap(self, query: Query):
        try:
            from backend.db.session import get_session
            from sqlalchemy import text
            with get_session() as session:
                session.execute(text("""
                    INSERT INTO knowledge_gaps
                    (id, question_id, question_text, questionnaire_id, missing_knowledge)
                    VALUES (:id, :qid, :qt, NULL, 'Auto-detected: no supporting chunks found')
                    ON CONFLICT DO NOTHING
                """), {
                    "id": str(uuid.uuid4()),
                    "qid": query.question_id,
                    "qt": query.question_text,
                })
        except Exception:
            pass  # Don't let gap logging break the pipeline


def build_orchestrator() -> PipelineOrchestrator:
    """Factory — wires all pipeline components based on config."""
    from backend.config import (
        get_llm_provider, get_embedding_provider,
        get_reranker_provider, load_config,
    )
    from backend.pipeline.retriever import HybridRetriever
    from backend.pipeline.generator import LLMGenerator
    from backend.pipeline.validators import PassthroughValidator, ValidationChain
    from backend.pipeline.scorer import CompositeConfidenceScorer
    from backend.pipeline.formatter import BasicFormatter

    cfg = load_config()
    llm = get_llm_provider()
    emb = get_embedding_provider()
    reranker = get_reranker_provider()

    validators = []
    if cfg["validators"].get("grounding", {}).get("enabled"):
        from backend.pipeline.grounding_validator import GroundingValidator
        validators.append(GroundingValidator(emb))
    else:
        validators.append(PassthroughValidator())

    if cfg["validators"].get("format", {}).get("enabled"):
        from backend.pipeline.format_validator import FormatValidator
        validators.append(FormatValidator(llm))

    cache = None
    if cfg["feature_flags"].get("semantic_cache"):
        from backend.services.semantic_cache import SemanticCache
        cache = SemanticCache(emb, llm)

    rejection_store = None
    if cfg["feature_flags"].get("rejection_memory"):
        from backend.services.rejection_store import RejectionStore
        rejection_store = RejectionStore(emb)

    retriever = HybridRetriever(emb)

    return PipelineOrchestrator(
        retriever=retriever,
        generator=LLMGenerator(llm),
        validator_chain=ValidationChain(validators),
        scorer=CompositeConfidenceScorer(),
        formatter=BasicFormatter(),
        reranker=reranker,
        cache=cache,
        rejection_store=rejection_store,
    )
