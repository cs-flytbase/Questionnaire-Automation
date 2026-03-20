"""
QuestAI V2 — FastAPI entrypoint.

Run from the questai-v2 directory:
  uvicorn backend.main:app --reload --host 0.0.0.0 --port 8000

Or use the start script:
  cd questai-v2 && python -m uvicorn backend.main:app --reload
"""
import os
from dotenv import load_dotenv

# Load .env from backend directory
_backend_dir = os.path.dirname(__file__)
load_dotenv(os.path.join(_backend_dir, ".env"))

from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from backend.api.routes import questionnaires, answers, gaps
from backend.api.routes.auth import router as auth_router
from backend.api.routes.knowledge_hub import router as knowledge_router
from backend.api.routes.questionnaire_upload import router as upload_router


@asynccontextmanager
async def lifespan(app: FastAPI):
    # ── Startup ──────────────────────────────────────────────
    try:
        from backend.db.session import init_db
        init_db()
        print("[startup] Database tables ready")
    except Exception as e:
        print(f"[startup] DB init warning: {e}")

    try:
        _seed_demo_users()
    except Exception as e:
        print(f"[startup] Demo seed skipped: {e}")

    try:
        from backend.pipeline.orchestrator import build_orchestrator
        from backend.config import load_config

        orchestrator = build_orchestrator()
        app.state.orchestrator = orchestrator
        app.state.cache = orchestrator.cache
        app.state.rejection_store = orchestrator.rejection_store

        cfg = load_config()
        if cfg["feature_flags"].get("bm25_retrieval"):
            try:
                orchestrator.retriever.load_bm25_index()
            except Exception as e:
                print(f"[startup] BM25 skipped: {e}")

        print("[startup] Pipeline ready")
    except Exception as e:
        print(f"[startup] Pipeline init warning (no OPENAI_API_KEY?): {e}")
        app.state.orchestrator = None
        app.state.cache = None
        app.state.rejection_store = None

    yield
    print("[shutdown] QuestAI V2 shutting down")


def _seed_demo_users():
    """Create admin and reviewer demo accounts if they don't exist."""
    from backend.db.session import get_session
    from sqlalchemy import text
    from passlib.context import CryptContext
    import uuid

    pwd = CryptContext(schemes=["bcrypt"], deprecated="auto")
    demo_users = [
        ("admin@questai.dev", "admin123", "Admin User", "admin"),
        ("reviewer@questai.dev", "review123", "Reviewer User", "reviewer"),
    ]

    with get_session() as session:
        for email, password, name, role in demo_users:
            existing = session.execute(
                text("SELECT id FROM users WHERE email = :e"), {"e": email}
            ).fetchone()
            if not existing:
                session.execute(text("""
                    INSERT INTO users (id, email, name, password_hash, role, is_active)
                    VALUES (:id, :email, :name, :ph, :role, true)
                """), {
                    "id": str(uuid.uuid4()),
                    "email": email,
                    "name": name,
                    "ph": pwd.hash(password),
                    "role": role,
                })
                print(f"[seed] Created demo user: {email}")


app = FastAPI(
    title="QuestAI V2",
    version="2.0.0",
    description="AI-powered security questionnaire automation",
    lifespan=lifespan,
)

# CORS — React dev server + production
allowed_origins = os.environ.get(
    "ALLOWED_ORIGINS",
    "http://localhost:5173,http://localhost:3000,http://localhost:4173",
).split(",")

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_router)
app.include_router(knowledge_router)
app.include_router(upload_router)
app.include_router(questionnaires.router)
app.include_router(answers.router)
app.include_router(gaps.router)


@app.get("/health")
def health():
    return {
        "status": "ok",
        "version": "2.0.0",
        "pipeline": "ready" if getattr(app.state, "orchestrator", None) else "no-openai-key",
    }


@app.get("/")
def root():
    return {"message": "QuestAI V2 API — visit /docs for interactive API docs"}
