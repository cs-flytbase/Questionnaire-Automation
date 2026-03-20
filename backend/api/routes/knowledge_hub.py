"""Knowledge Hub routes — documents and KB entries CRUD."""
from __future__ import annotations
import uuid
import io
from typing import Optional

from fastapi import APIRouter, UploadFile, File, Form, HTTPException, Depends
from pydantic import BaseModel
from sqlalchemy import text

from backend.db.session import get_session
from backend.api.dependencies import require_reviewer_or_admin, require_admin

router = APIRouter(prefix="/api/knowledge", tags=["knowledge"])


# ─── Documents ───────────────────────────────────────────────────────────────

@router.get("/documents")
def list_documents():
    with get_session() as session:
        rows = session.execute(text("""
            SELECT id, title, file_type, trust_tier, status, is_synced, created_at
            FROM documents ORDER BY created_at DESC
        """)).fetchall()
    return [
        {
            "id": r.id,
            "title": r.title,
            "file_type": r.file_type,
            "trust_tier": r.trust_tier,
            "status": r.status,
            "is_synced": r.is_synced,
            "created_at": r.created_at.isoformat() if r.created_at else None,
        }
        for r in rows
    ]


@router.post("/documents/upload")
async def upload_document(
    file: UploadFile = File(...),
    title: Optional[str] = Form(None),
    trust_tier: int = Form(3),
    current_user: dict = Depends(require_reviewer_or_admin),
):
    """Upload a document and trigger chunking + embedding in background."""
    content = await file.read()
    filename = file.filename or "upload"
    ext = filename.rsplit(".", 1)[-1].lower() if "." in filename else "txt"
    doc_title = title or filename

    doc_id = str(uuid.uuid4())
    with get_session() as session:
        session.execute(text("""
            INSERT INTO documents (id, title, file_type, trust_tier, status, is_synced, synced_by)
            VALUES (:id, :title, :ft, :tier, 'pending', false, :uid)
        """), {
            "id": doc_id,
            "title": doc_title,
            "ft": ext,
            "tier": trust_tier,
            "uid": current_user["id"],
        })

    # Trigger ingestion in background (non-blocking)
    import asyncio
    asyncio.create_task(_ingest_document(doc_id, content, ext, trust_tier))

    return {"document_id": doc_id, "title": doc_title, "status": "pending"}


async def _ingest_document(doc_id: str, content: bytes, ext: str, trust_tier: int):
    """Chunk and embed document asynchronously."""
    import asyncio
    loop = asyncio.get_event_loop()
    try:
        await loop.run_in_executor(None, _ingest_sync, doc_id, content, ext, trust_tier)
    except Exception as e:
        print(f"[ingestion] Failed for doc {doc_id}: {e}")
        with get_session() as session:
            session.execute(
                text("UPDATE documents SET status = 'error' WHERE id = :id"),
                {"id": doc_id},
            )


def _ingest_sync(doc_id: str, content: bytes, ext: str, trust_tier: int):
    from backend.services.ingestion import ingest_document
    ingest_document(doc_id, content, ext, trust_tier)


@router.patch("/documents/{doc_id}/sync")
def toggle_sync(doc_id: str, current_user: dict = Depends(require_reviewer_or_admin)):
    with get_session() as session:
        row = session.execute(
            text("SELECT is_synced FROM documents WHERE id = :id"), {"id": doc_id}
        ).fetchone()
        if not row:
            raise HTTPException(404, "Document not found")
        new_val = not row.is_synced
        session.execute(
            text("UPDATE documents SET is_synced = :val, synced_by = :uid WHERE id = :id"),
            {"val": new_val, "uid": current_user["id"], "id": doc_id},
        )
    return {"document_id": doc_id, "is_synced": new_val}


@router.delete("/documents/{doc_id}")
def delete_document(doc_id: str, current_user: dict = Depends(require_admin)):
    with get_session() as session:
        session.execute(text("DELETE FROM documents WHERE id = :id"), {"id": doc_id})
    return {"document_id": doc_id, "deleted": True}


# ─── KB Entries ──────────────────────────────────────────────────────────────

class KbEntryCreate(BaseModel):
    question: str
    answer: str
    source_label: str = "Manual entry"
    trust_tier: int = 1


class KbEntryUpdate(BaseModel):
    question: Optional[str] = None
    answer: Optional[str] = None
    source_label: Optional[str] = None
    is_active: Optional[bool] = None


@router.get("/kb")
def list_kb_entries(active_only: bool = True):
    where = "WHERE is_active = true" if active_only else ""
    with get_session() as session:
        rows = session.execute(text(f"""
            SELECT id, question, answer, source_label, trust_tier,
                   is_active, created_at, updated_at
            FROM kb_entries {where}
            ORDER BY created_at DESC
        """)).fetchall()
    return [
        {
            "id": r.id,
            "question": r.question,
            "answer": r.answer,
            "source_label": r.source_label,
            "trust_tier": r.trust_tier,
            "is_active": r.is_active,
            "created_at": r.created_at.isoformat() if r.created_at else None,
        }
        for r in rows
    ]


@router.post("/kb", status_code=201)
def create_kb_entry(
    body: KbEntryCreate,
    current_user: dict = Depends(require_reviewer_or_admin),
):
    entry_id = str(uuid.uuid4())
    with get_session() as session:
        session.execute(text("""
            INSERT INTO kb_entries
            (id, question, answer, source_label, trust_tier, is_active, created_by, updated_by)
            VALUES (:id, :q, :a, :sl, :tier, true, :uid, :uid)
        """), {
            "id": entry_id,
            "q": body.question,
            "a": body.answer,
            "sl": body.source_label,
            "tier": body.trust_tier,
            "uid": current_user["id"],
        })

    # Embed in background
    import asyncio
    try:
        loop = asyncio.get_event_loop()
        if loop.is_running():
            loop.create_task(_embed_kb_entry(entry_id, body.question + " " + body.answer))
    except Exception:
        pass

    return {"id": entry_id, "question": body.question}


async def _embed_kb_entry(entry_id: str, text_content: str):
    import asyncio
    loop = asyncio.get_event_loop()
    try:
        await loop.run_in_executor(None, _embed_kb_sync, entry_id, text_content)
    except Exception as e:
        print(f"[embed] KB entry {entry_id} failed: {e}")


def _embed_kb_sync(entry_id: str, text_content: str):
    from backend.config import get_embedding_provider
    emb = get_embedding_provider()
    vec = emb.embed_one(text_content)
    vec_str = "[" + ",".join(str(x) for x in vec) + "]"
    with get_session() as session:
        session.execute(
            text("UPDATE kb_entries SET embedding = CAST(:vec AS vector) WHERE id = :id"),
            {"vec": vec_str, "id": entry_id},
        )


@router.patch("/kb/{entry_id}")
def update_kb_entry(
    entry_id: str,
    body: KbEntryUpdate,
    current_user: dict = Depends(require_reviewer_or_admin),
):
    sets = []
    params: dict = {"id": entry_id, "uid": current_user["id"]}
    if body.question is not None:
        sets.append("question = :q")
        params["q"] = body.question
    if body.answer is not None:
        sets.append("answer = :a")
        params["a"] = body.answer
    if body.source_label is not None:
        sets.append("source_label = :sl")
        params["sl"] = body.source_label
    if body.is_active is not None:
        sets.append("is_active = :active")
        params["active"] = body.is_active

    if not sets:
        raise HTTPException(400, "Nothing to update")

    sets.append("updated_by = :uid")
    sets.append("updated_at = now()")
    with get_session() as session:
        session.execute(
            text(f"UPDATE kb_entries SET {', '.join(sets)} WHERE id = :id"),
            params,
        )
    return {"id": entry_id, "updated": True}


@router.delete("/kb/{entry_id}")
def delete_kb_entry(entry_id: str, current_user: dict = Depends(require_admin)):
    with get_session() as session:
        session.execute(text("DELETE FROM kb_entries WHERE id = :id"), {"id": entry_id})
    return {"id": entry_id, "deleted": True}
