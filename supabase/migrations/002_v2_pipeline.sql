-- ============================================================
-- QuestAI V2 — Pipeline tables migration
-- Run in Supabase SQL editor AFTER 001_initial_schema.sql
-- ============================================================

-- Enable uuid-ossp if not already enabled
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ──────────────────────────────────────────────
-- 1. Add upload_path to documents
-- ──────────────────────────────────────────────
ALTER TABLE public.documents
    ADD COLUMN IF NOT EXISTS upload_path TEXT;

-- ──────────────────────────────────────────────
-- 2. knowledge_chunks — chunked document content for retrieval
-- ──────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.knowledge_chunks (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    document_id  UUID NOT NULL REFERENCES public.documents(id) ON DELETE CASCADE,
    chunk_text   TEXT NOT NULL,
    page_number  INTEGER,
    chunk_index  INTEGER NOT NULL DEFAULT 0,
    embedding    vector(1536),
    created_at   TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS knowledge_chunks_document_idx
    ON public.knowledge_chunks (document_id);

-- Vector index (run after data is loaded):
-- CREATE INDEX ON public.knowledge_chunks
--     USING ivfflat (embedding vector_cosine_ops) WITH (lists = 100);

-- ──────────────────────────────────────────────
-- 3. canonical_answers — semantic cache store
-- ──────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.canonical_answers (
    id                  UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    question_embedding  vector(1536) NOT NULL,
    question_text       TEXT NOT NULL,
    answer_text         TEXT NOT NULL,
    source_doc_ids      TEXT[],
    confidence          FLOAT,
    approved_by         UUID REFERENCES public.users(id),
    approved_at         TIMESTAMPTZ DEFAULT now(),
    use_count           INTEGER DEFAULT 0,
    metadata            JSONB DEFAULT '{}'
);

CREATE INDEX IF NOT EXISTS canonical_answers_embedding_idx
    ON public.canonical_answers
    USING ivfflat (question_embedding vector_cosine_ops)
    WITH (lists = 50);

-- ──────────────────────────────────────────────
-- 4. rejected_answers — negative example store
-- ──────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.rejected_answers (
    id                   UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    question_embedding   vector(1536) NOT NULL,
    question_text        TEXT NOT NULL,
    bad_answer_text      TEXT,
    rejection_reason     TEXT,
    rejection_type       TEXT,  -- hallucination|wrong_context|outdated|missing_qualifier
    rejected_by          UUID REFERENCES public.users(id),
    rejected_at          TIMESTAMPTZ DEFAULT now(),
    metadata             JSONB DEFAULT '{}'
);

CREATE INDEX IF NOT EXISTS rejected_answers_embedding_idx
    ON public.rejected_answers
    USING ivfflat (question_embedding vector_cosine_ops)
    WITH (lists = 50);

-- ──────────────────────────────────────────────
-- 5. Add resolved_at to knowledge_gaps (if not present)
-- ──────────────────────────────────────────────
ALTER TABLE public.knowledge_gaps
    ADD COLUMN IF NOT EXISTS resolved_at TIMESTAMPTZ;

ALTER TABLE public.knowledge_gaps
    ADD COLUMN IF NOT EXISTS detected_at TIMESTAMPTZ DEFAULT now();

-- Backfill detected_at from created_at if it exists
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'knowledge_gaps' AND column_name = 'created_at'
    ) THEN
        UPDATE public.knowledge_gaps SET detected_at = created_at WHERE detected_at IS NULL;
    END IF;
END
$$;

-- ──────────────────────────────────────────────
-- 6. RLS for new tables
-- ──────────────────────────────────────────────
ALTER TABLE public.knowledge_chunks    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.canonical_answers   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rejected_answers    ENABLE ROW LEVEL SECURITY;

-- knowledge_chunks — all authenticated can read
CREATE POLICY "chunks_read" ON public.knowledge_chunks
    FOR SELECT USING (auth.role() = 'authenticated');
CREATE POLICY "chunks_write" ON public.knowledge_chunks
    FOR ALL USING (public.current_user_role() = 'admin');

-- canonical_answers — all authenticated can read; admin writes
CREATE POLICY "canonical_read" ON public.canonical_answers
    FOR SELECT USING (auth.role() = 'authenticated');
CREATE POLICY "canonical_write" ON public.canonical_answers
    FOR ALL USING (public.current_user_role() = 'admin');

-- rejected_answers — admin only
CREATE POLICY "rejected_read" ON public.rejected_answers
    FOR SELECT USING (public.current_user_role() = 'admin');
CREATE POLICY "rejected_write" ON public.rejected_answers
    FOR ALL USING (public.current_user_role() = 'admin');
