"""OpenAI LLM provider."""
from __future__ import annotations
import json
from typing import Optional

from openai import OpenAI

from backend.providers.base import LLMProvider, LLMConfig


class OpenAIProvider(LLMProvider):
    def __init__(self, api_key: str, default_model: str = "gpt-4o-mini"):
        self.client = OpenAI(api_key=api_key)
        self.default_model = default_model

    def complete(self, prompt: str, config: Optional[LLMConfig] = None) -> str:
        cfg = config or LLMConfig(model=self.default_model)
        messages = []
        if cfg.system_prompt:
            messages.append({"role": "system", "content": cfg.system_prompt})
        messages.append({"role": "user", "content": prompt})

        response = self.client.chat.completions.create(
            model=cfg.model,
            messages=messages,
            max_tokens=cfg.max_tokens,
            temperature=cfg.temperature,
        )
        return response.choices[0].message.content.strip()

    def complete_structured(self, prompt: str, schema: dict,
                            config: Optional[LLMConfig] = None) -> dict:
        cfg = config or LLMConfig(model=self.default_model, max_tokens=200)
        text = self.complete(prompt, cfg)
        # Strip markdown code fences if present
        text = text.strip()
        if text.startswith("```"):
            text = text.split("```")[1]
            if text.startswith("json"):
                text = text[4:]
        try:
            return json.loads(text)
        except json.JSONDecodeError:
            return {}
