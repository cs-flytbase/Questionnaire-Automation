"""
FastAPI application — V2 QuestAI 
Startup:
  - Builds pipeline orchestrator
  - Loads BM25 index from approved documents
  - Wires rejection store and cache to app state
"""
from __future__ import annotations
import os
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from backend.api.routes import questionnaires, answers, gaps


@asynccontextmanager
async def lifespan(app: FastAPI):
    # ── Startup ──────────────────────────────────────────────
    from backend.pipeline.orchestrator import build_orchestrator
    from backend.config import load_config

    orchestrator = build_orchestrator()
    app.state.orchestrator = orchestrator
    app.state.cache = orchestrator.cache
    app.state.rejection_store = orchestrator.rejection_store

    # Build BM25 index if enabled
    cfg = load_config()
    if cfg["feature_flags"].get("bm25_retrieval"):
        try:
            orchestrator.retriever.load_bm25_index()
        except Exception as e:
            print(f"[startup] BM25 index build skipped: {e}")

    print("[startup] QuestAI V2 pipeline ready")
    yield
    # ── Shutdown ─────────────────────────────────────────────
    print("[shutdown] QuestAI V2 shutting down")


app = FastAPI(title="QuestAI V2", version="2.0.0", lifespan=lifespan)

# CORS — allow the React frontend (Vite dev server or production build)
allowed_origins = os.environ.get(
    "ALLOWED_ORIGINS",
    "http://localhost:5173,http://localhost:3000"
).split(",")

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(questionnaires.router)
app.include_router(answers.router)
app.include_router(gaps.router)


@app.get("/health")
def health():
    return {"status": "ok", "version": "2.0.0"}
