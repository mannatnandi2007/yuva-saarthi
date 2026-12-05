-- ============================================================================
-- Rollback for 20261205010000_share_summaries.sql
-- Non-destructive privilege/policy rollback runs first.
-- Destructive table removal is guarded and must be approved/executed separately
-- so user-generated share records are never silently dropped.
-- ============================================================================

-- 1. Non-destructive security rollback (blocks all access immediately)
DROP POLICY IF EXISTS shared_summaries_delete_own ON public.shared_summaries;
DROP POLICY IF EXISTS shared_summaries_update_own ON public.shared_summaries;
DROP POLICY IF EXISTS shared_summaries_insert_own ON public.shared_summaries;
DROP POLICY IF EXISTS shared_summaries_select_own ON public.shared_summaries;

REVOKE ALL ON TABLE public.shared_summaries FROM service_role;
REVOKE ALL ON TABLE public.shared_summaries FROM authenticated;
REVOKE ALL ON TABLE public.shared_summaries FROM anon;
REVOKE ALL ON TABLE public.shared_summaries FROM PUBLIC;

-- 2. Destructive data-removal safety guard (never silently drops user rows)
DO $$
DECLARE
    row_count BIGINT;
BEGIN
    IF to_regclass('public.shared_summaries') IS NOT NULL THEN
        SELECT count(*) INTO row_count FROM public.shared_summaries;
        IF row_count > 0 THEN
            RAISE NOTICE 'Preserved public.shared_summaries (% existing row(s)). Destructive DROP TABLE requires explicit approval.', row_count;
        END IF;
    END IF;
END
$$;

-- 3. SEPARATE DESTRUCTIVE ROLLBACK (REQUIRES EXPLICIT APPROVAL & EMPTY/BACKED-UP TABLE):
-- DROP INDEX IF EXISTS public.idx_shared_summaries_expires;
-- DROP INDEX IF EXISTS public.idx_shared_summaries_user;
-- DROP TABLE IF EXISTS public.shared_summaries;
