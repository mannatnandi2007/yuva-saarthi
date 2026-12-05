-- Phase 3: Unknown age bands use the youngest age range (0-12).
-- Preserve the existing retrieval function, owner and permissions.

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
        'WHEN p_user_age_band IS NULL OR p_user_age_band = ''other'' THEN NULL'
    ) <> 2
    OR regexp_count(v_definition, 'ELSE NULL') <> 2
    THEN
        RAISE EXCEPTION
            'Expected previous age mappings not found. Migration aborted.';
    END IF;

    -- Minimum age: NULL/other and all unrecognized bands become 0.
    v_definition := regexp_replace(
        v_definition,
        'WHEN p_user_age_band IS NULL OR p_user_age_band = ''other'' THEN NULL',
        'WHEN p_user_age_band IS NULL OR p_user_age_band = ''other'' THEN 0'
    );

    -- Maximum age: NULL/other become 12.
    v_definition := regexp_replace(
        v_definition,
        'WHEN p_user_age_band IS NULL OR p_user_age_band = ''other'' THEN NULL',
        'WHEN p_user_age_band IS NULL OR p_user_age_band = ''other'' THEN 12'
    );

    -- Unrecognized values also default to 0-12.
    v_definition := regexp_replace(v_definition, 'ELSE NULL', 'ELSE 0');
    v_definition := regexp_replace(v_definition, 'ELSE NULL', 'ELSE 12');

    EXECUTE v_definition;
END;
$migration$;
