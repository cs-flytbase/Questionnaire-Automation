"""
Question extractor — reads an uploaded file and returns a list of questions.

Detection strategy:
  - Excel/CSV: looks for a column named "question", "Question", "Q", etc.
    Falls back to first non-empty column in each row.
  - PDF/DOCX: extracts text, then splits on numbered lines ("1.", "Q1:", etc.)
    or lines ending with "?"
"""
from __future__ import annotations
import re
import io
from typing import List


def extract_questions(content: bytes, ext: str) -> List[str]:
    """Return a list of question strings from the file bytes."""
    ext = ext.lower().lstrip(".")
    if ext in ("xlsx", "xls"):
        return _from_excel(content)
    if ext == "csv":
        return _from_csv(content)
    if ext == "pdf":
        return _from_pdf(content)
    if ext in ("docx", "doc"):
        return _from_docx(content)
    # Fallback: treat as plain text
    return _from_text(content.decode("utf-8", errors="replace"))


# ─── Excel ────────────────────────────────────────────────────────────────────

def _from_excel(content: bytes) -> List[str]:
    import openpyxl
    wb = openpyxl.load_workbook(io.BytesIO(content), data_only=True)
    ws = wb.active

    # Find the question column index
    q_col = None
    headers = [str(c.value).strip().lower() if c.value else "" for c in ws[1]]
    for i, h in enumerate(headers):
        if h in ("question", "q", "questions", "question text", "query"):
            q_col = i
            break

    questions = []
    start_row = 2 if q_col is not None else 1

    for row in ws.iter_rows(min_row=start_row, values_only=True):
        if q_col is not None:
            val = row[q_col] if q_col < len(row) else None
        else:
            # Take first non-empty cell
            val = next((c for c in row if c is not None and str(c).strip()), None)

        if val and str(val).strip():
            q = str(val).strip()
            if len(q) > 5:  # Skip very short cells
                questions.append(q)

    return questions


# ─── CSV ─────────────────────────────────────────────────────────────────────

def _from_csv(content: bytes) -> List[str]:
    import csv
    text = content.decode("utf-8", errors="replace")
    reader = csv.reader(io.StringIO(text))
    rows = list(reader)
    if not rows:
        return []

    # Find question column
    headers = [h.strip().lower() for h in rows[0]]
    q_col = None
    for i, h in enumerate(headers):
        if h in ("question", "q", "questions", "question text", "query"):
            q_col = i
            break

    questions = []
    start = 1 if q_col is not None else 0

    for row in rows[start:]:
        if not row:
            continue
        val = row[q_col] if (q_col is not None and q_col < len(row)) else (row[0] if row else None)
        if val and val.strip() and len(val.strip()) > 5:
            questions.append(val.strip())

    return questions


# ─── PDF ─────────────────────────────────────────────────────────────────────

def _from_pdf(content: bytes) -> List[str]:
    try:
        from pypdf import PdfReader
        reader = PdfReader(io.BytesIO(content))
        text = "\n".join(page.extract_text() or "" for page in reader.pages)
        return _from_text(text)
    except Exception as e:
        raise ValueError(f"PDF parse failed: {e}")


# ─── DOCX ────────────────────────────────────────────────────────────────────

def _from_docx(content: bytes) -> List[str]:
    try:
        from docx import Document
        doc = Document(io.BytesIO(content))
        text = "\n".join(p.text for p in doc.paragraphs)
        return _from_text(text)
    except Exception as e:
        raise ValueError(f"DOCX parse failed: {e}")


# ─── Text heuristics ─────────────────────────────────────────────────────────

_NUMBERED = re.compile(r"^\s*(?:\d+[\.\):]|Q\d+[\.\):]?)\s+(.+)", re.IGNORECASE)
_QUESTION_MARK = re.compile(r".+\?$")


def _from_text(text: str) -> List[str]:
    """Heuristic extraction from plain text."""
    questions = []
    for line in text.splitlines():
        line = line.strip()
        if not line or len(line) < 10:
            continue

        # Numbered: "1. Do you have a SOC 2 report?"
        m = _NUMBERED.match(line)
        if m:
            questions.append(m.group(1).strip())
            continue

        # Ends with question mark
        if _QUESTION_MARK.match(line):
            questions.append(line)
            continue

    # If no structured questions found, fall back to all non-empty lines
    if not questions:
        questions = [l.strip() for l in text.splitlines() if len(l.strip()) > 15]

    return questions[:200]  # Cap at 200 questions per file
