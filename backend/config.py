"""
Load config from config/pipeline.yaml and wire providers.
"""
import os
import yaml
from functools import lru_cache
from pathlib import Path


class Settings:
    """Simple settings object that reads from environment variables."""
    database_url: str = os.environ.get("DATABASE_URL", "")
    jwt_secret: str = os.environ.get("JWT_SECRET", "changeme")
    jwt_algorithm: str = os.environ.get("JWT_ALGORITHM", "HS256")
    jwt_expire_minutes: int = int(os.environ.get("JWT_EXPIRE_MINUTES", "60"))
    openai_api_key: str = os.environ.get("OPENAI_API_KEY", "")
    embedding_dim: int = int(os.environ.get("EMBEDDING_DIM", "1536"))
    top_k_retrieval: int = int(os.environ.get("TOP_K_RETRIEVAL", "6"))


settings = Settings()

CONFIG_PATH = Path(__file__).parent.parent / "config" / "pipeline.yaml"


@lru_cache(maxsize=1)
def load_config() -> dict:
    if CONFIG_PATH.exists():
        with open(CONFIG_PATH) as f:
            return yaml.safe_load(f)
    return _default_config()


def _default_config() -> dict:
    return {
        "providers": {"llm": "openai", "embedding": "openai", "reranker": "null"},
        "models": {
            "llm_default": "gpt-4o-mini",
            "llm_quality": "gpt-4o",
            "llm_fast": "gpt-4o-mini",
            "embedding": "text-embedding-3-small",
            "reranker": "cross-encoder/ms-marco-MiniLM-L-6-v2",
        },
        "retrieval": {"top_k": 8, "rrf_k": 60, "min_rerank_score": 0.4, "bm25_weight": 0.4},
        "validators": {
            "grounding": {"enabled": False, "min_grounding_score": 0.5},
            "format": {"enabled": False},
        },
        "confidence": {
            "thresholds": {"high": 0.75, "medium": 0.45, "low": 0.20},
            "signals": {
                "retrieval_strength": {"weight": 0.30},
                "source_agreement": {"weight": 0.25},
                "llm_self_eval": {"weight": 0.25},
                "grounding": {"weight": 0.20},
            },
        },
        "ingestion": {"chunk_size": 400, "chunk_overlap": 40},
        "feature_flags": {
            "require_document_approval": True,
            "semantic_cache": False,
            "rejection_memory": False,
            "contradiction_check": False,
            "bm25_retrieval": False,
            "sse_streaming": True,
        },
    }


def get_llm_provider():
    from backend.providers.llm.openai_provider import OpenAIProvider
    cfg = load_config()
    return OpenAIProvider(
        api_key=os.environ["OPENAI_API_KEY"],
        default_model=cfg["models"]["llm_default"],
    )


def get_embedding_provider():
    from backend.providers.embedding.openai_embedder import OpenAIEmbedder
    cfg = load_config()
    return OpenAIEmbedder(
        api_key=os.environ["OPENAI_API_KEY"],
        model=cfg["models"]["embedding"],
    )


def get_reranker_provider():
    cfg = load_config()
    reranker_name = cfg["providers"].get("reranker", "null")
    if reranker_name == "cross_encoder":
        try:
            from backend.providers.reranker.cross_encoder import CrossEncoderReranker
            return CrossEncoderReranker()
        except ImportError:
            pass
    from backend.providers.reranker.null_reranker import NullReranker
    return NullReranker()
