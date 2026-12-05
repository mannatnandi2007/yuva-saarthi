-- Phase 3: Fail-closed age-band filtering.
-- Preserve the existing hybrid retrieval function, owner and permissions.
-- NULL, "other", under-13 and unknown age bands must return no KB results.

DO $migration$
DECLARE
    v_definition TEXT;
BEGIN
    SELECT pg_get_functiondef(
        'public.match_kb_chunks(vector,text,integer,text,text,text,text)'::regprocedure
    )
    INTO v_definition;

    IF regexp_count(
        v_definition,
        'WHEN p_user_age_band IS NULL[[:space:]]+OR p_user_age_band = ''other'' THEN 13'
    ) <> 1
    OR regexp_count(
        v_definition,
        'WHEN p_user_age_band IS NULL[[:space:]]+OR p_user_age_band = ''other'' THEN 15'
    ) <> 1
    THEN
        RAISE EXCEPTION
            'Expected age-band mappings were not found exactly once. Migration aborted.';
    END IF;

    v_definition := regexp_replace(
        v_definition,
        'WHEN p_user_age_band IS NULL[[:space:]]+OR p_user_age_band = ''other'' THEN 13',
        'WHEN p_user_age_band IS NULL OR p_user_age_band = ''other'' THEN NULL'
    );

    v_definition := regexp_replace(
        v_definition,
        'WHEN p_user_age_band IS NULL[[:space:]]+OR p_user_age_band = ''other'' THEN 15',
        'WHEN p_user_age_band IS NULL OR p_user_age_band = ''other'' THEN NULL'
    );

    EXECUTE v_definition;
END;
$migration$;
