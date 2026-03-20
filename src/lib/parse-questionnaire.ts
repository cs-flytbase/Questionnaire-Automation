import * as XLSX from "xlsx";

/**
 * parseQuestionnaire — extract questions from an uploaded file.
 *
 * Supported formats:
 *   Excel (.xlsx / .xls) — finds the "Question" column (or first text column)
 *   CSV                  — finds the "Question" column (or first text column)
 *   Plain text / Markdown — one question per line
 *   DOCX                 — extracts text from XML content inside the ZIP
 *   PDF                  — best-effort text extraction (line-by-line)
 *
 * Returns an array of deduplicated question strings.
 */

// ─── Helpers ────────────────────────────────────────────────────────────────

function readAsText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => resolve((e.target?.result as string) ?? "");
    reader.onerror = () => reject(new Error("Failed to read file"));
    reader.readAsText(file);
  });
}

function readAsArrayBuffer(file: File): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => resolve(e.target?.result as ArrayBuffer);
    reader.onerror = () => reject(new Error("Failed to read file"));
    reader.readAsArrayBuffer(file);
  });
}

/** Strip leading numbering: "1.", "Q1.", "Q1)", "(1)", etc. */
function cleanQuestion(raw: string): string {
  return raw
    .trim()
    .replace(/^\(?\d+[\.\)\:]\)?\s+/, "")        // "1. " or "(1) "
    .replace(/^Q\d+[\.\)\:]\s*/i, "")            // "Q1. " or "Q1) "
    .replace(/^(Question|Q)\s*\d*[\.\)\:]\s*/i, "") // "Question 1: "
    .trim();
}

/** Is a cell value likely a column header (not a real question)? */
function isHeaderLike(val: string): boolean {
  const t = val.trim().toLowerCase();
  // Exact match on common single-word headers
  return /^(#|no\.?|s\.?\s*no\.?|sr\.?\s*no\.?|questions?|prompts?|items?|fields?|responses?|answers?|sections?|categories?|texts?|descriptions?|remarks?|comments?|notes?)$/i.test(t);
}

/** Is a string a plausible question / statement (long enough, has words)? */
function isPlausibleQuestion(val: string): boolean {
  const t = val.trim();
  if (t.length < 8) return false;
  // Must contain at least two "words" (not just a single token or a number)
  if (t.split(/\s+/).length < 2) return false;
  // Skip cells that are only numbers or special chars
  if (/^[\d\s\.\-\_\|\,\:]+$/.test(t)) return false;
  return true;
}

/** Deduplicate and cap result list. */
function dedup(questions: string[], max = 200): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const q of questions) {
    const key = q.toLowerCase().slice(0, 80);
    if (!seen.has(key)) {
      seen.add(key);
      result.push(q);
    }
    if (result.length >= max) break;
  }
  return result;
}

// ─── Excel ──────────────────────────────────────────────────────────────────

async function parseXlsx(file: File): Promise<string[]> {
  const buffer = await readAsArrayBuffer(file);
  const wb = XLSX.read(buffer, { type: "array" });
  const ws = wb.Sheets[wb.SheetNames[0]];

  // sheet_to_json with header:1 gives us string[][] (one array per row)
  const rows: unknown[][] = XLSX.utils.sheet_to_json(ws, { header: 1, defval: "" });
  if (rows.length === 0) return [];

  // Find the question column
  const firstRow = (rows[0] as unknown[]).map((c) => String(c ?? "").trim());
  const qColIdx = firstRow.findIndex((h) =>
    /^(questions?|prompts?|q\.?$|q\d|items?|descriptions?|pregunta[s]?)/i.test(h)
  );

  let colIdx: number;
  let startRow: number;

  if (qColIdx >= 0) {
    // Found a dedicated question column
    colIdx = qColIdx;
    startRow = 1; // skip header
  } else {
    // No question column header — scan all columns for the one with the most text content
    colIdx = _bestTextColumn(rows);
    // Skip row 0 if it looks like a header row
    startRow = isHeaderLike(String(rows[0]?.[colIdx] ?? "")) ? 1 : 0;
  }

  const questions: string[] = [];
  for (let r = startRow; r < rows.length; r++) {
    const cell = String((rows[r] as unknown[])[colIdx] ?? "").trim();
    if (isPlausibleQuestion(cell)) {
      questions.push(cleanQuestion(cell));
    }
  }

  return dedup(questions);
}

/** Find the column index whose non-empty cells have the most average text length (likely the question column). */
function _bestTextColumn(rows: unknown[][]): number {
  if (rows.length === 0) return 0;
  const numCols = Math.max(...rows.map((r) => (r as unknown[]).length));
  let bestCol = 0;
  let bestScore = -1;

  for (let c = 0; c < Math.min(numCols, 10); c++) {
    const cells = rows
      .map((r) => String((r as unknown[])[c] ?? "").trim())
      .filter((v) => v.length > 0);
    const avgLen = cells.reduce((s, v) => s + v.length, 0) / Math.max(cells.length, 1);
    // Favour columns with longer average text (questions > short codes/numbers)
    if (avgLen > bestScore) {
      bestScore = avgLen;
      bestCol = c;
    }
  }
  return bestCol;
}

// ─── CSV ────────────────────────────────────────────────────────────────────

async function parseCsv(file: File): Promise<string[]> {
  const raw = await readAsText(file);

  // Detect delimiter: comma, semicolon, or tab
  const firstLine = raw.split(/\r?\n/)[0] ?? "";
  const delim = firstLine.includes("\t") ? "\t" : firstLine.includes(";") ? ";" : ",";

  const allRows = raw.split(/\r?\n/).map((line) =>
    line.split(delim).map((cell) => cell.replace(/^["']|["']$/g, "").trim())
  );

  if (allRows.length === 0) return [];

  const header = allRows[0].map((h) => h.toLowerCase());
  const qIdx = header.findIndex((h) =>
    /^(questions?|prompts?|q\.?$|q\d|items?|descriptions?)/i.test(h)
  );

  let colIdx: number;
  let startRow: number;

  if (qIdx >= 0) {
    colIdx = qIdx;
    startRow = 1;
  } else {
    // Check if first row looks like headers
    const firstRowLooksLikeHeader = allRows[0].every(
      (cell) => cell.length < 40 && !cell.includes("?") && !cell.match(/[a-z]{3,}.*[a-z]{3,}/i)
    );
    colIdx = 0;
    startRow = firstRowLooksLikeHeader ? 1 : 0;
  }

  const questions: string[] = [];
  for (let r = startRow; r < allRows.length; r++) {
    const cell = allRows[r][colIdx] ?? "";
    if (isPlausibleQuestion(cell)) {
      questions.push(cleanQuestion(cell));
    }
  }

  return dedup(questions);
}

// ─── DOCX ───────────────────────────────────────────────────────────────────

async function parseDocx(file: File): Promise<string[]> {
  // DOCX is a ZIP archive; word/document.xml contains the text as XML.
  // We extract text by finding all <w:t> tag content — works without a zip library
  // by scanning the raw bytes for XML text patterns.
  const buffer = await readAsArrayBuffer(file);
  const bytes = new Uint8Array(buffer);
  const decoder = new TextDecoder("utf-8", { fatal: false });

  // Convert to string — the XML inside the zip will be partially readable
  // We look for XML text node patterns like: <w:t ...>actual text here</w:t>
  let raw = "";
  try {
    raw = decoder.decode(bytes);
  } catch {
    raw = String.fromCharCode(...bytes.slice(0, 200_000));
  }

  // Extract content of <w:t> tags (Word text runs)
  const textRuns: string[] = [];
  const tagRe = /<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>/g;
  let m: RegExpExecArray | null;
  while ((m = tagRe.exec(raw)) !== null) {
    if (m[1].trim()) textRuns.push(m[1]);
  }

  if (textRuns.length > 0) {
    // Group runs into lines by splitting on paragraph boundaries
    // (w:p marks paragraph end — heuristic: long gap in runs means new line)
    const joined = textRuns.join(" ");
    return parseLines(joined);
  }

  // Fallback: try reading as plain text (works for older .doc files exported as text)
  const text = await readAsText(file);
  return parseLines(text);
}

// ─── PDF ────────────────────────────────────────────────────────────────────

async function parsePdf(file: File): Promise<string[]> {
  // PDF is a binary format; without pdf.js we can only extract visible ASCII text.
  // We scan for text objects in the PDF stream: BT ... (text here) ... ET
  const buffer = await readAsArrayBuffer(file);
  const bytes = new Uint8Array(buffer);

  let raw = "";
  for (let i = 0; i < Math.min(bytes.length, 500_000); i++) {
    const ch = bytes[i];
    // Only keep printable ASCII + newline
    if ((ch >= 32 && ch <= 126) || ch === 10 || ch === 13) {
      raw += String.fromCharCode(ch);
    }
  }

  // Extract text from PDF string objects: (text content) or <hex content>
  const lines: string[] = [];
  // Match parenthesised PDF string literals: (Some text here)
  const pdfStr = /\(([^)]{8,})\)/g;
  let m: RegExpExecArray | null;
  while ((m = pdfStr.exec(raw)) !== null) {
    const candidate = m[1].replace(/\\n/g, "\n").replace(/\\\d{3}/g, "").trim();
    if (isPlausibleQuestion(candidate)) {
      lines.push(candidate);
    }
  }

  if (lines.length > 0) return dedup(lines.map(cleanQuestion));

  // Last resort: treat raw printable lines as potential questions
  return parseLines(raw);
}

// ─── Plain text ─────────────────────────────────────────────────────────────

function parseLines(text: string): string[] {
  const lines = text.split(/\r?\n/);
  const questions: string[] = [];

  for (const line of lines) {
    const t = line.trim();

    // Skip empty, very short, or header-like lines
    if (!t || t.length < 10) continue;
    if (isHeaderLike(t)) continue;

    // Keep if it looks like a question / statement
    if (isPlausibleQuestion(t)) {
      questions.push(cleanQuestion(t));
    }
  }

  // If we got very few results, be even more lenient — take all non-blank lines ≥ 15 chars
  if (questions.length < 3) {
    return dedup(
      lines
        .map((l) => l.trim())
        .filter((l) => l.length >= 15 && !isHeaderLike(l))
        .map(cleanQuestion)
    );
  }

  return dedup(questions);
}

// ─── Main entry point ────────────────────────────────────────────────────────

export async function parseQuestionnaire(file: File): Promise<string[]> {
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";

  try {
    if (ext === "xlsx" || ext === "xls") return await parseXlsx(file);
    if (ext === "csv")                   return await parseCsv(file);
    if (ext === "docx" || ext === "doc") return await parseDocx(file);
    if (ext === "pdf")                   return await parsePdf(file);
    // txt, md, etc.
    const text = await readAsText(file);
    return parseLines(text);
  } catch (err) {
    console.error("[parseQuestionnaire] Error:", err);
    // Final fallback: try reading as text
    try {
      const text = await readAsText(file);
      return parseLines(text);
    } catch {
      return [];
    }
  }
}
