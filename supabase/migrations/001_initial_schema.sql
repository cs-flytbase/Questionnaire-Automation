-- ============================================================
-- QuestAI V2 — Initial Schema
-- Run this in your Supabase SQL editor (Dashboard → SQL Editor)
-- ============================================================

-- Enable pgvector extension (required for embeddings)
CREATE EXTENSION IF NOT EXISTS vector;

-- ──────────────────────────────────────────────
-- 1. Users (mirrors Supabase auth.users)
-- ──────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.users (
    id            UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    email         TEXT UNIQUE NOT NULL,
    name          TEXT NOT NULL,
    role          TEXT NOT NULL DEFAULT 'reviewer' CHECK (role IN ('admin', 'reviewer')),
    is_active     BOOLEAN DEFAULT true,
    created_at    TIMESTAMPTZ DEFAULT now(),
    metadata      JSONB DEFAULT '{}'
);

-- Auto-create user row on sign-up
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.users (id, email, name, role)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'name', split_part(NEW.email, '@', 1)),
    COALESCE(NEW.raw_user_meta_data->>'role', 'reviewer')
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ──────────────────────────────────────────────
-- 2. Documents
-- ──────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.documents (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title       TEXT NOT NULL,
    file_type   TEXT NOT NULL DEFAULT 'pdf',
    trust_tier  INTEGER NOT NULL DEFAULT 3 CHECK (trust_tier BETWEEN 1 AND 5),
    status      TEXT NOT NULL DEFAULT 'approved',
    is_synced   BOOLEAN NOT NULL DEFAULT true,
    synced_at   TIMESTAMPTZ,
    synced_by   UUID REFERENCES public.users(id),
    created_at  TIMESTAMPTZ DEFAULT now()
);

-- ──────────────────────────────────────────────
-- 3. Knowledge Base — Manual Q&A entries
-- ──────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.kb_entries (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    question     TEXT NOT NULL,
    answer       TEXT NOT NULL,
    source_label TEXT NOT NULL DEFAULT 'Manual entry',
    trust_tier   INTEGER NOT NULL DEFAULT 1 CHECK (trust_tier BETWEEN 1 AND 5),
    is_active    BOOLEAN NOT NULL DEFAULT true,
    created_by   UUID REFERENCES public.users(id),
    updated_by   UUID REFERENCES public.users(id),
    created_at   TIMESTAMPTZ DEFAULT now(),
    updated_at   TIMESTAMPTZ DEFAULT now(),
    embedding    vector(1536),
    metadata     JSONB DEFAULT '{}'
);

CREATE INDEX IF NOT EXISTS kb_entries_is_active_idx ON public.kb_entries (is_active);
-- Vector index (run after data is loaded to avoid empty-index error)
-- CREATE INDEX ON public.kb_entries USING ivfflat (embedding vector_cosine_ops) WITH (lists = 50);

-- ──────────────────────────────────────────────
-- 4. Questionnaires
-- ──────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.questionnaires (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title           TEXT NOT NULL,
    status          TEXT NOT NULL DEFAULT 'pending',
    assigned_to     UUID REFERENCES public.users(id),
    context_profile JSONB DEFAULT '{}',
    created_at      TIMESTAMPTZ DEFAULT now()
);

-- ──────────────────────────────────────────────
-- 5. Questions
-- ──────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.questions (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    questionnaire_id  UUID NOT NULL REFERENCES public.questionnaires(id) ON DELETE CASCADE,
    question_text     TEXT NOT NULL,
    order_index       INTEGER NOT NULL DEFAULT 0,
    created_at        TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS questions_questionnaire_idx ON public.questions (questionnaire_id, order_index);

-- ──────────────────────────────────────────────
-- 6. Answers
-- ──────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.answers (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    question_id       UUID NOT NULL REFERENCES public.questions(id) ON DELETE CASCADE,
    answer_text       TEXT,
    status            TEXT NOT NULL DEFAULT 'not_reviewed'
                        CHECK (status IN ('not_reviewed','in_review','edited','approved','flagged')),
    confidence_tier   TEXT,
    locked_by         UUID REFERENCES public.users(id),
    locked_at         TIMESTAMPTZ,
    last_edited_by    UUID REFERENCES public.users(id),
    missing_knowledge TEXT,
    version           INTEGER NOT NULL DEFAULT 1,
    sources           JSONB DEFAULT '[]',
    created_at        TIMESTAMPTZ DEFAULT now(),
    updated_at        TIMESTAMPTZ DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS answers_question_id_unique ON public.answers (question_id);
CREATE INDEX IF NOT EXISTS answers_status_idx ON public.answers (status);

-- Auto-update updated_at
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS answers_updated_at ON public.answers;
CREATE TRIGGER answers_updated_at
  BEFORE UPDATE ON public.answers
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ──────────────────────────────────────────────
-- 7. Presence sessions
-- ──────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.presence_sessions (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id           UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    questionnaire_id  UUID NOT NULL REFERENCES public.questionnaires(id) ON DELETE CASCADE,
    question_id       UUID REFERENCES public.questions(id),
    last_seen         TIMESTAMPTZ DEFAULT now(),
    UNIQUE (user_id, questionnaire_id)
);

CREATE INDEX IF NOT EXISTS presence_questionnaire_idx ON public.presence_sessions (questionnaire_id, last_seen);

-- ──────────────────────────────────────────────
-- 8. Activity log
-- ──────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.activity_log (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    questionnaire_id  UUID NOT NULL REFERENCES public.questionnaires(id) ON DELETE CASCADE,
    question_id       UUID REFERENCES public.questions(id),
    user_id           UUID REFERENCES public.users(id),
    event_type        TEXT NOT NULL,
    old_value         TEXT,
    new_value         TEXT,
    created_at        TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS activity_questionnaire_idx ON public.activity_log (questionnaire_id, created_at DESC);

-- ──────────────────────────────────────────────
-- 9. Knowledge gaps
-- ──────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.knowledge_gaps (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    question_id         UUID NOT NULL REFERENCES public.questions(id) ON DELETE CASCADE,
    question_text       TEXT NOT NULL,
    question_embedding  vector(1536),
    missing_knowledge   TEXT NOT NULL,
    questionnaire_id    UUID REFERENCES public.questionnaires(id),
    resolved            BOOLEAN NOT NULL DEFAULT false,
    created_at          TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS knowledge_gaps_resolved_idx ON public.knowledge_gaps (resolved, created_at DESC);

-- ──────────────────────────────────────────────
-- 10. Row-Level Security
-- ──────────────────────────────────────────────
ALTER TABLE public.users             ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.documents         ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kb_entries        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.questionnaires    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.questions         ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.answers           ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.presence_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_log      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.knowledge_gaps    ENABLE ROW LEVEL SECURITY;

-- Helper: get current user's role
CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS TEXT AS $$
  SELECT role FROM public.users WHERE id = auth.uid();
$$ LANGUAGE sql SECURITY DEFINER STABLE;

-- users — anyone can read their own row; admin can read all
CREATE POLICY "users_self_read"   ON public.users FOR SELECT USING (id = auth.uid() OR public.current_user_role() = 'admin');
CREATE POLICY "users_self_update" ON public.users FOR UPDATE USING (id = auth.uid());

-- documents — admin can write; all authenticated can read
CREATE POLICY "docs_read"   ON public.documents FOR SELECT USING (auth.role() = 'authenticated');
CREATE POLICY "docs_write"  ON public.documents FOR ALL    USING (public.current_user_role() = 'admin');

-- kb_entries — admin can write; all authenticated can read active entries
CREATE POLICY "kb_read"  ON public.kb_entries FOR SELECT USING (auth.role() = 'authenticated' AND is_active = true);
CREATE POLICY "kb_write" ON public.kb_entries FOR ALL    USING (public.current_user_role() = 'admin');

-- questionnaires — all authenticated can read; admin can write
CREATE POLICY "q_read"  ON public.questionnaires FOR SELECT USING (auth.role() = 'authenticated');
CREATE POLICY "q_write" ON public.questionnaires FOR ALL    USING (public.current_user_role() = 'admin');

-- questions — all authenticated can read
CREATE POLICY "qs_read"  ON public.questions FOR SELECT USING (auth.role() = 'authenticated');
CREATE POLICY "qs_write" ON public.questions FOR ALL    USING (public.current_user_role() = 'admin');

-- answers — all authenticated can read and update
CREATE POLICY "ans_read"   ON public.answers FOR SELECT USING (auth.role() = 'authenticated');
CREATE POLICY "ans_update" ON public.answers FOR UPDATE USING (auth.role() = 'authenticated');

-- presence_sessions — users manage their own
CREATE POLICY "pres_read"   ON public.presence_sessions FOR SELECT USING (auth.role() = 'authenticated');
CREATE POLICY "pres_upsert" ON public.presence_sessions FOR ALL    USING (user_id = auth.uid());

-- activity_log — all authenticated can read; backend (service role) writes
CREATE POLICY "act_read" ON public.activity_log FOR SELECT USING (auth.role() = 'authenticated');

-- knowledge_gaps — all authenticated can read and update (mark resolved)
CREATE POLICY "gaps_read"   ON public.knowledge_gaps FOR SELECT USING (auth.role() = 'authenticated');
CREATE POLICY "gaps_update" ON public.knowledge_gaps FOR UPDATE USING (auth.role() = 'authenticated');

-- ──────────────────────────────────────────────
-- 11. Realtime — enable for live collaboration
-- ──────────────────────────────────────────────
ALTER PUBLICATION supabase_realtime ADD TABLE public.answers;
ALTER PUBLICATION supabase_realtime ADD TABLE public.presence_sessions;
ALTER PUBLICATION supabase_realtime ADD TABLE public.knowledge_gaps;

-- ──────────────────────────────────────────────
-- 12. Seed — demo questionnaire (optional)
-- ──────────────────────────────────────────────
-- Uncomment to pre-load sample data for testing:
/*
INSERT INTO public.questionnaires (title, status) VALUES
  ('Security Vendor Assessment Q1 2026', 'completed'),
  ('SOC 2 Readiness Questionnaire', 'pending');
*/
