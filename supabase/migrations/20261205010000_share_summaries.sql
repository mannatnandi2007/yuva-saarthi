-- ============================================================================
-- Yuva Saarthi — Share Summary Links Migration
-- Stores user-generated shareable summary snapshots with expiration & revocation
-- Security: RLS enabled; anon/PUBLIC revoked; owner-only policies for authenticated;
--           restricted public token access mediated solely by the backend.
-- ============================================================================

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'uuid-ossp') THEN
        CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
    END IF;
END
$$;

SELECT set_config('search_path', 'public, extensions', true);

CREATE TABLE IF NOT EXISTS public.shared_summaries (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    session_id UUID REFERENCES public.sessions(id) ON DELETE SET NULL,
    title TEXT,
    summary_text TEXT NOT NULL CHECK (char_length(summary_text) >= 1 AND char_length(summary_text) <= 10000),
    expires_at TIMESTAMP WITH TIME ZONE,
    revoked BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_shared_summaries_user
    ON public.shared_summaries(user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_shared_summaries_expires
    ON public.shared_summaries(expires_at);

-- Enable Row Level Security and lock down table privileges
ALTER TABLE public.shared_summaries ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.shared_summaries FROM PUBLIC;
REVOKE ALL ON TABLE public.shared_summaries FROM anon;
REVOKE ALL ON TABLE public.shared_summaries FROM authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.shared_summaries TO authenticated;
GRANT ALL ON TABLE public.shared_summaries TO service_role;

-- Owner-scoped policies for authenticated Supabase JWT callers (no anon policies)
DROP POLICY IF EXISTS shared_summaries_select_own ON public.shared_summaries;
CREATE POLICY shared_summaries_select_own
    ON public.shared_summaries
    FOR SELECT
    TO authenticated
    USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS shared_summaries_insert_own ON public.shared_summaries;
CREATE POLICY shared_summaries_insert_own
    ON public.shared_summaries
    FOR INSERT
    TO authenticated
    WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS shared_summaries_update_own ON public.shared_summaries;
CREATE POLICY shared_summaries_update_own
    ON public.shared_summaries
    FOR UPDATE
    TO authenticated
    USING ((SELECT auth.uid()) = user_id)
    WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS shared_summaries_delete_own ON public.shared_summaries;
CREATE POLICY shared_summaries_delete_own
    ON public.shared_summaries
    FOR DELETE
    TO authenticated
    USING ((SELECT auth.uid()) = user_id);
