"""
Document ingestion service.
Reads raw bytes, splits into chunks, embeds each chunk, writes to DB.
"""
from __future__ import annotations
import uuid
from typing import List

from sqlalchemy import text
from backend.db.session import get_session
from backend.config import load_config, get_embedding_provider


def _chunk_text(text_content: str, chunk_size: int = 400, overlap: int = 40) -> List[str]:
    """Split text into overlapping word-level chunks."""
    words = text_content.split()
    chunks = []
    start = 0
    while start < len(words):
        end = min(start + chunk_size, len(words))
        chunk = " ".join(words[start:end])
        if chunk.strip():
            chunks.append(chunk.strip())
        if end == len(words):
            break
        start += chunk_size - overlap
    return chunks


def _extract_text(content: bytes, ext: str) -> str:
    """Extract plain text from bytes depending on file extension."""
    ext = ext.lower().lstrip(".")

    if ext in ("txt", "md"):
        return content.decode("utf-8", errors="replace")

    if ext == "pdf":
        try:
            import io
            from pypdf import PdfReader
            reader = PdfReader(io.BytesIO(content))
            return "\n\n".join(page.extract_text() or "" for page in reader.pages)
        except Exception as e:
            raise ValueError(f"PDF extraction failed: {e}")

    if ext in ("docx", "doc"):
        try:
            import io
            from docx import Document
            doc = Document(io.BytesIO(content))
            return "\n".join(p.text for p in doc.paragraphs if p.text.strip())
        except Exception as e:
            raise ValueError(f"DOCX extraction failed: {e}")

    if ext in ("xlsx", "xls"):
        try:
            import io
            import openpyxl
            wb = openpyxl.load_workbook(io.BytesIO(content), data_only=True)
            lines = []
            for sheet in wb.worksheets:
                for row in sheet.iter_rows(values_only=True):
                    line = " | ".join(str(c) for c in row if c is not None)
                    if line.strip():
                        lines.append(line)
            return "\n".join(lines)
        except Exception as e:
            raise ValueError(f"Excel extraction failed: {e}")

    if ext == "csv":
        try:
            import csv
            import io
            reader = csv.reader(io.StringIO(content.decode("utf-8", errors="replace")))
            return "\n".join(" | ".join(row) for row in reader if any(c.strip() for c in row))
        except Exception as e:
            raise ValueError(f"CSV extraction failed: {e}")

    # Fallback: try to decode as text
    return content.decode("utf-8", errors="replace")


def ingest_document(doc_id: str, content: bytes, ext: str, trust_tier: int = 3):
    """Extract text, chunk, embed, persist. Called synchronously."""
    cfg = load_config()["ingestion"]
    chunk_size = cfg.get("chunk_size", 400)
    chunk_overlap = cfg.get("chunk_overlap", 40)

    # Extract text
    full_text = _extract_text(content, ext)
    if not full_text.strip():
        _mark_status(doc_id, "error")
        return

    # Chunk
    chunks = _chunk_text(full_text, chunk_size, chunk_overlap)
    if not chunks:
        _mark_status(doc_id, "error")
        return

    # Embed all chunks in one batch request
    emb_provider = get_embedding_provider()
    embeddings = emb_provider.embed(chunks)

    # Persist chunks
    with get_session() as session:
        for idx, (chunk_text, vec) in enumerate(zip(chunks, embeddings)):
            vec_str = "[" + ",".join(str(x) for x in vec) + "]"
            session.execute(text("""
                INSERT INTO chunks (id, document_id, text, chunk_index, trust_tier, embedding)
                VALUES (:id, :doc_id, :text, :idx, :tier, CAST(:vec AS vector))
            """), {
                "id": str(uuid.uuid4()),
                "doc_id": doc_id,
                "text": chunk_text,
                "idx": idx,
                "tier": trust_tier,
                "vec": vec_str,
            })

    _mark_status(doc_id, "approved", synced=True)


def _mark_status(doc_id: str, status: str, synced: bool = False):
    with get_session() as session:
        session.execute(
            text("""
                UPDATE documents
                SET status = :status, is_synced = :synced, synced_at = now()
                WHERE id = :id
            """),
            {"status": status, "synced": synced, "id": doc_id},
        )
