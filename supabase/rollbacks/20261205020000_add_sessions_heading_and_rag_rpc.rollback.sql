-- ============================================================================
-- Rollback for 20261205020000_add_sessions_heading_and_rag_rpc.sql
-- Non-destructive RPC rollback drops only the function.
-- Destructive column removal (sessions.heading) is guarded and must be
-- approved/executed separately so existing session headings are never silently lost.
-- ============================================================================

-- 1. Non-destructive RPC rollback
REVOKE ALL ON FUNCTION public.match_rag_documents(VECTOR(384), INT) FROM service_role;
REVOKE ALL ON FUNCTION public.match_rag_documents(VECTOR(384), INT) FROM authenticated;
REVOKE ALL ON FUNCTION public.match_rag_documents(VECTOR(384), INT) FROM anon;
REVOKE ALL ON FUNCTION public.match_rag_documents(VECTOR(384), INT) FROM PUBLIC;

DROP FUNCTION IF EXISTS public.match_rag_documents(VECTOR(384), INT);

-- 2. Destructive column-removal safety guard (never silently drops user session headings)
DO $$
DECLARE
    populated_count BIGINT;
BEGIN
    IF EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'sessions'
          AND column_name = 'heading'
    ) THEN
        SELECT count(*) INTO populated_count
        FROM public.sessions
        WHERE heading IS NOT NULL;
        IF populated_count > 0 THEN
            RAISE NOTICE 'Preserved public.sessions.heading (% populated row(s)). Destructive DROP COLUMN requires explicit approval.', populated_count;
        END IF;
    END IF;
END
$$;

-- 3. SEPARATE DESTRUCTIVE ROLLBACK (REQUIRES EXPLICIT APPROVAL & BACKUP):
-- ALTER TABLE public.sessions DROP COLUMN IF EXISTS heading;
