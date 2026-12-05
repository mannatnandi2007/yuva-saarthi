-- ============================================================================
-- Yuva Saarthi — Add sessions.heading column and restricted match_rag_documents RPC
-- Fixes:
--   1. chat_service.py updating/reading sessions.heading (42703 column missing)
--   2. folder_rag_service.py calling rpc('match_rag_documents') (PGRST202 missing)
-- Security:
--   - Preserves all existing sessions rows (nullable TEXT column).
--   - Restricts match_rag_documents EXECUTE to service_role only (revoked from PUBLIC/anon/authenticated).
-- ============================================================================

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'vector') THEN
        CREATE EXTENSION IF NOT EXISTS vector;
    END IF;
END
$$;

SELECT set_config('search_path', 'public, extensions', true);

ALTER TABLE public.sessions
    ADD COLUMN IF NOT EXISTS heading TEXT;

CREATE OR REPLACE FUNCTION public.match_rag_documents(
    query_embedding VECTOR(384),
    match_count INT DEFAULT 3
)
RETURNS TABLE (
    id UUID,
    source TEXT,
    title TEXT,
    chunk_text TEXT,
    similarity DOUBLE PRECISION
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public, extensions
AS $$
    SELECT
        rd.id,
        rd.source,
        rd.title,
        rd.chunk_text,
        (1 - (rd.embedding <=> query_embedding))::DOUBLE PRECISION AS similarity
    FROM public.rag_documents AS rd
    WHERE rd.embedding IS NOT NULL
    ORDER BY rd.embedding <=> query_embedding
    LIMIT LEAST(GREATEST(COALESCE(match_count, 3), 1), 50);
$$;

REVOKE ALL ON FUNCTION public.match_rag_documents(VECTOR(384), INT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.match_rag_documents(VECTOR(384), INT) FROM anon;
REVOKE ALL ON FUNCTION public.match_rag_documents(VECTOR(384), INT) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.match_rag_documents(VECTOR(384), INT) TO service_role;
