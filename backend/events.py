"""Simple synchronous event bus for pipeline events."""
from typing import Callable, Any
from collections import defaultdict

_handlers: dict[str, list[Callable]] = defaultdict(list)


def on(event: str, handler: Callable):
    _handlers[event].append(handler)


def emit(event: str, payload: dict[str, Any] = None):
    for handler in _handlers.get(event, []):
        try:
            handler(payload or {})
        except Exception:
            pass  # Don't let event handler failures break pipeline
