"""LLM answer generator — reads source chunks and generates an answer."""
from __future__ import annotations

from backend.models.contracts import RetrievalResult, RawAnswer
from backend.providers.base import LLMProvider, LLMConfig
from backend.config import load_config


SYSTEM_PROMPT = """You are a security compliance expert helping answer questionnaire questions.
Answer based ONLY on the provided source documents.
If the sources don't contain enough information to answer, say "UNANSWERABLE".
Be precise, factual, and concise. Do not speculate beyond the source material."""


class LLMGenerator:
    def __init__(self, llm: LLMProvider):
        self.llm = llm

    def run(self, result: RetrievalResult) -> RawAnswer:
        cfg = load_config()

        if not result.chunks:
            return RawAnswer(
                query=result.query,
                answer_text="",
                source_chunks=[],
                metadata={"unanswerable": True, "reason": "no_chunks"},
            )

        prompt = self._build_prompt(result)
        model = self._select_model(result.query.question_type, cfg)
        llm_cfg = LLMConfig(
            model=model,
            max_tokens=600,
            temperature=0.2,
            system_prompt=SYSTEM_PROMPT,
        )

        raw_text = self.llm.complete(prompt, llm_cfg)

        unanswerable = "UNANSWERABLE" in raw_text.upper()
        self_confidence = self._extract_self_confidence(raw_text)

        return RawAnswer(
            query=result.query,
            answer_text="" if unanswerable else raw_text,
            source_chunks=result.chunks,
            llm_self_confidence=self_confidence,
            metadata={"unanswerable": unanswerable},
        )

    def _build_prompt(self, result: RetrievalResult) -> str:
        sources = "\n\n".join(
            f"[Source {i+1} — {c.document_title}, trust tier {c.trust_tier}]\n{c.text}"
            for i, c in enumerate(result.chunks[:6])
        )

        negatives = result.query.metadata.get("negative_examples", [])
        neg_section = ""
        if negatives:
            examples = "\n".join(
                f"- Do NOT write: {n['bad_answer'][:120]} (reason: {n['reason']})"
                for n in negatives
            )
            neg_section = f"\n\nKnown bad patterns to avoid:\n{examples}\n"

        context_section = ""
        ctx = result.query.context
        if ctx:
            lines = []
            if ctx.get("deployment"):
                lines.append(f"Deployment: {ctx['deployment']}")
            if ctx.get("region"):
                lines.append(f"Region: {ctx['region']}")
            if ctx.get("hard_constraints"):
                lines.append("Hard constraints: " + "; ".join(ctx["hard_constraints"]))
            if ctx.get("soft_preferences"):
                lines.append("Preferences: " + "; ".join(ctx["soft_preferences"]))
            if lines:
                context_section = "\n\nContext:\n" + "\n".join(lines)

        format_hint = ""
        spec = result.query.format_spec
        if spec.get("type") == "yes_no":
            format_hint = "\nAnswer with Yes or No, then a brief explanation."
        elif spec.get("word_limit"):
            format_hint = f"\nKeep answer under {spec['word_limit']} words."

        return f"""Source documents:
{sources}
{neg_section}{context_section}

Question: {result.query.question_text}
{format_hint}
Answer:"""

    def _select_model(self, question_type: str, cfg: dict) -> str:
        models = cfg.get("models", {})
        if question_type == "yes_no":
            return models.get("llm_fast", "gpt-4o-mini")
        return models.get("llm_default", "gpt-4o-mini")

    def _extract_self_confidence(self, text: str) -> float:
        """Heuristic: presence of hedging language lowers confidence."""
        hedges = ["may ", "might ", "possibly", "unclear", "uncertain",
                  "not sure", "potentially", "could be"]
        lower = text.lower()
        hedge_count = sum(1 for h in hedges if h in lower)
        return max(0.3, 1.0 - hedge_count * 0.15)
