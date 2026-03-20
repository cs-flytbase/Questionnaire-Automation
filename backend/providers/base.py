"""Provider protocols / abstract base classes."""
from __future__ import annotations
from abc import ABC, abstractmethod
from dataclasses import dataclass
from typing import Any, Optional


@dataclass
class LLMConfig:
    model: str
    max_tokens: int = 500
    temperature: float = 0.2
    system_prompt: Optional[str] = None


class LLMProvider(ABC):
    @abstractmethod
    def complete(self, prompt: str, config: Optional[LLMConfig] = None) -> str: ...

    @abstractmethod
    def complete_structured(self, prompt: str, schema: dict,
                            config: Optional[LLMConfig] = None) -> dict: ...


class EmbeddingProvider(ABC):
    @abstractmethod
    def embed(self, texts: list[str]) -> list[list[float]]: ...

    @abstractmethod
    def embed_one(self, text: str) -> list[float]: ...


class RerankerProvider(ABC):
    @abstractmethod
    def rerank(self, query: str, chunks: list, min_score: float = 0.0) -> list: ...
