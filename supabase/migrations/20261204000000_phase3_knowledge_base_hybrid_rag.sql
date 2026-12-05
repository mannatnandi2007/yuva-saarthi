-- ============================================================
-- PHASE 3: KNOWLEDGE BASE AND HYBRID RAG
-- COMPLETE FORWARD MIGRATION (ONE-TIME VERSIONED MIGRATION)
--
-- Creates six new kb_* tables and their objects.
-- Preserves legacy rag_documents and legacy RPC functions.
-- Uses existing VECTOR(384) embeddings.
-- Apply once through the reviewed migration workflow; do not rerun after success.
-- ============================================================

BEGIN;
-- ============================================================
-- SECTION 1: TABLES
-- ============================================================

CREATE TABLE public.kb_sources (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL UNIQUE,
    publisher TEXT,
    url TEXT,
    authority_level TEXT NOT NULL
        CHECK (authority_level IN ('high', 'medium')),
    license_note TEXT,
    default_language TEXT,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE public.kb_documents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    source_id UUID NOT NULL
        REFERENCES public.kb_sources(id) ON DELETE RESTRICT,

    title TEXT NOT NULL,

    domain TEXT NOT NULL CHECK (
        domain IN (
            'mental_health',
            'academics',
            'puberty_body',
            'sexual_reproductive_health',
            'relationships',
            'career',
            'general_life',
            'safety_resources'
        )
    ),

    age_band_min SMALLINT NOT NULL CHECK (age_band_min >= 13),

    age_band_max SMALLINT NOT NULL CHECK (
        age_band_max >= age_band_min
        AND age_band_max <= 25
    ),

    language TEXT NOT NULL,
    version TEXT NOT NULL,
    file_path TEXT,
    content_hash TEXT,

    status TEXT NOT NULL DEFAULT 'draft'
        CHECK (status IN (
            'draft',
            'in_review',
            'approved',
            'retired',
            'flagged'
        )),

    reviewer_name TEXT,
    review_comment TEXT,

    reviewed_at TIMESTAMPTZ,
    last_reviewed DATE,
    review_due DATE,

    age_appropriateness_reviewed BOOLEAN
        NOT NULL DEFAULT FALSE,

    safety_scan_status TEXT NOT NULL DEFAULT 'pending'
        CHECK (safety_scan_status IN (
            'pending',
            'passed',
            'reviewed',
            'flagged'
        )),

    safety_flags JSONB NOT NULL DEFAULT '[]'::jsonb
        CHECK (jsonb_typeof(safety_flags) = 'array'),

    last_verified DATE,

    ingested_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    UNIQUE (source_id, title, version)
);
CREATE TABLE public.kb_chunks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    document_id UUID NOT NULL
        REFERENCES public.kb_documents(id) ON DELETE CASCADE,

    chunk_index INTEGER NOT NULL CHECK (chunk_index >= 0),

    heading_path TEXT,
    page_number INTEGER,

    text TEXT NOT NULL,
    token_count INTEGER NOT NULL CHECK (token_count >= 0),
    language TEXT NOT NULL,

    embedding VECTOR(384),
    embedding_model TEXT NOT NULL,
    embedding_version TEXT NOT NULL,

    domain TEXT NOT NULL,
    age_band_min SMALLINT NOT NULL,
    age_band_max SMALLINT NOT NULL,

    source_authority TEXT NOT NULL
        CHECK (source_authority IN ('high', 'medium')),

    status TEXT NOT NULL DEFAULT 'draft'
        CHECK (status IN (
            'draft',
            'in_review',
            'approved',
            'retired',
            'flagged'
        )),

    safety_flagged BOOLEAN NOT NULL DEFAULT FALSE,

    safety_flags JSONB NOT NULL DEFAULT '[]'::jsonb
        CHECK (jsonb_typeof(safety_flags) = 'array'),

    content_hash TEXT,
    search_vector TSVECTOR,

    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    UNIQUE (document_id, chunk_index),

    CHECK (age_band_min >= 13),
    CHECK (
        age_band_max >= age_band_min
        AND age_band_max <= 25
    )
);
CREATE TABLE public.kb_ingestion_runs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    finished_at TIMESTAMPTZ,

    mode TEXT NOT NULL
        CHECK (mode IN ('full', 'incremental', 'dry_run')),

    docs_added INTEGER NOT NULL DEFAULT 0,
    docs_updated INTEGER NOT NULL DEFAULT 0,
    docs_skipped INTEGER NOT NULL DEFAULT 0,
    docs_retired INTEGER NOT NULL DEFAULT 0,
    chunks_written INTEGER NOT NULL DEFAULT 0,

    errors JSONB NOT NULL DEFAULT '[]'::jsonb,

    embedding_model TEXT,
    embedding_version TEXT,

    triggered_by TEXT
);
CREATE TABLE public.kb_review_log (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    document_id UUID NOT NULL
        REFERENCES public.kb_documents(id) ON DELETE RESTRICT,

    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    from_status TEXT,
    to_status TEXT NOT NULL,

    reviewer_name TEXT NOT NULL,
    comment TEXT
);
CREATE TABLE public.kb_retrieval_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    session_hash TEXT,

    router_labels JSONB NOT NULL DEFAULT '[]'::jsonb,
    filters_applied JSONB NOT NULL DEFAULT '{}'::jsonb,

    chunk_ids UUID[] NOT NULL DEFAULT '{}',
    scores DOUBLE PRECISION[] NOT NULL DEFAULT '{}',

    embedding_model TEXT,
    embedding_version TEXT,

    grounded BOOLEAN NOT NULL DEFAULT FALSE,
    fallback_used BOOLEAN NOT NULL DEFAULT FALSE,

    latency_ms INTEGER,

    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- ============================================================
-- SECTION 2: INDEXES
-- ============================================================

CREATE INDEX idx_kb_documents_domain_status
    ON public.kb_documents (domain, status);
CREATE INDEX idx_kb_documents_age_band
    ON public.kb_documents (age_band_min, age_band_max);
CREATE INDEX idx_kb_documents_source
    ON public.kb_documents (source_id);
CREATE INDEX idx_kb_chunks_domain_status
    ON public.kb_chunks (domain, status);
CREATE INDEX idx_kb_chunks_age_band
    ON public.kb_chunks (age_band_min, age_band_max);
CREATE INDEX idx_kb_chunks_document
    ON public.kb_chunks (document_id);
CREATE INDEX idx_kb_chunks_search_vector
    ON public.kb_chunks USING GIN (search_vector);
CREATE INDEX idx_kb_review_log_document
    ON public.kb_review_log (document_id, created_at DESC);
CREATE INDEX idx_kb_retrieval_logs_created
    ON public.kb_retrieval_logs (created_at DESC);
CREATE INDEX idx_kb_chunks_embedding_hnsw
    ON public.kb_chunks
    USING hnsw (embedding vector_cosine_ops);
-- ============================================================
-- SECTION 3: SEARCH VECTOR MAINTENANCE
-- ============================================================

CREATE OR REPLACE FUNCTION public.kb_update_search_vector()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.search_vector :=
        to_tsvector('simple', COALESCE(NEW.text, ''));

    RETURN NEW;
END;
$$;
CREATE TRIGGER trg_kb_chunks_search_vector
BEFORE INSERT OR UPDATE
ON public.kb_chunks
FOR EACH ROW
EXECUTE FUNCTION public.kb_update_search_vector();
-- ============================================================
-- SECTION 4: DOCUMENT APPROVAL VALIDATION
-- ============================================================

CREATE OR REPLACE FUNCTION public.kb_validate_document_approval()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    v_authority_level TEXT;
    v_approval_required BOOLEAN := FALSE;
BEGIN
    -- New documents must always begin as drafts.
    IF TG_OP = 'INSERT' THEN

        IF NEW.status <> 'draft' THEN
            RAISE EXCEPTION
                'New knowledge documents must start as draft';
        END IF;

        RETURN NEW;
    END IF;

    -- Critical metadata of an approved document cannot be
    -- changed without first moving it back into review.
    IF OLD.status = 'approved'
       AND (
           OLD.source_id IS DISTINCT FROM NEW.source_id
           OR OLD.title IS DISTINCT FROM NEW.title
           OR OLD.domain IS DISTINCT FROM NEW.domain
           OR OLD.language IS DISTINCT FROM NEW.language
           OR OLD.version IS DISTINCT FROM NEW.version
           OR OLD.file_path IS DISTINCT FROM NEW.file_path
           OR OLD.content_hash IS DISTINCT FROM NEW.content_hash
           OR OLD.age_band_min IS DISTINCT FROM NEW.age_band_min
           OR OLD.age_band_max IS DISTINCT FROM NEW.age_band_max
           OR OLD.reviewer_name IS DISTINCT FROM NEW.reviewer_name
           OR OLD.review_comment IS DISTINCT FROM NEW.review_comment
           OR OLD.review_due IS DISTINCT FROM NEW.review_due
           OR OLD.last_verified IS DISTINCT FROM NEW.last_verified
           OR OLD.safety_scan_status IS DISTINCT FROM NEW.safety_scan_status
           OR OLD.safety_flags IS DISTINCT FROM NEW.safety_flags
           OR OLD.age_appropriateness_reviewed
                IS DISTINCT FROM NEW.age_appropriateness_reviewed
       )
    THEN
        RAISE EXCEPTION
            'Move the approved document back to in_review before changing critical approval metadata';
    END IF;

    -- Approval checks run whenever a document transitions
    -- into approved status.
    IF NEW.status = 'approved'
       AND OLD.status IS DISTINCT FROM 'approved'
    THEN
        v_approval_required := TRUE;
    END IF;

    IF v_approval_required THEN

        -- Approval must follow the review stage.
        IF OLD.status <> 'in_review' THEN
            RAISE EXCEPTION
                'Document must be in_review before approval';
        END IF;

        IF NEW.reviewer_name IS NULL
           OR btrim(NEW.reviewer_name) = '' THEN
            RAISE EXCEPTION
                'Reviewer name is required for approval';
        END IF;

        -- Younger age groups require explicit age review.
        IF NEW.age_band_min <= 15
           AND NOT NEW.age_appropriateness_reviewed THEN
            RAISE EXCEPTION
                'Age appropriateness review is required';
        END IF;

        IF NEW.safety_scan_status NOT IN ('passed', 'reviewed') THEN
            RAISE EXCEPTION
                'Safety scan must pass or be reviewed before approval';
        END IF;

        -- Any remaining safety flags block approval.
        IF NEW.safety_flags <> '[]'::jsonb THEN
            RAISE EXCEPTION
                'Resolve all safety flags before approving the document';
        END IF;

        -- Approval requires at least one reviewed, safe chunk.
        IF NOT EXISTS (
            SELECT 1
            FROM public.kb_chunks AS c
            WHERE c.document_id = NEW.id
        ) THEN
            RAISE EXCEPTION
                'A document must contain at least one chunk before approval';
        END IF;

        IF EXISTS (
            SELECT 1
            FROM public.kb_chunks AS c
            WHERE c.document_id = NEW.id
              AND (
                    c.status <> 'in_review'
                    OR c.safety_flagged = TRUE
                    OR c.safety_flags <> '[]'::jsonb
              )
        ) THEN
            RAISE EXCEPTION
                'All document chunks must be in_review and have no unresolved safety flags before approval';
        END IF;

        SELECT authority_level
        INTO v_authority_level
        FROM public.kb_sources
        WHERE id = NEW.source_id;

        IF NOT FOUND THEN
            RAISE EXCEPTION
                'Knowledge source does not exist';
        END IF;

        -- Sensitive health content requires high authority
        -- or documented reviewer justification.
        IF NEW.domain IN (
            'mental_health',
            'puberty_body',
            'sexual_reproductive_health'
        )
        AND v_authority_level <> 'high'
        AND (
            NEW.review_comment IS NULL
            OR btrim(NEW.review_comment) = ''
        ) THEN
            RAISE EXCEPTION
                'Sensitive health documents require high source authority or reviewer justification';
        END IF;

        IF NEW.domain = 'safety_resources'
           AND NEW.last_verified IS NULL THEN
            RAISE EXCEPTION
                'Safety resources require a verification date';
        END IF;

        NEW.reviewed_at := now();
        NEW.last_reviewed := CURRENT_DATE;
    END IF;

    RETURN NEW;
END;
$$;
CREATE TRIGGER trg_kb_validate_document_approval
BEFORE INSERT OR UPDATE
ON public.kb_documents
FOR EACH ROW
EXECUTE FUNCTION public.kb_validate_document_approval();
-- ============================================================
-- SECTION 5: CHUNK METADATA AND STATUS SAFEGUARDS
-- ============================================================

CREATE OR REPLACE FUNCTION public.kb_sync_chunk_metadata()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    parent_document RECORD;
BEGIN
    SELECT
        d.domain,
        d.age_band_min,
        d.age_band_max,
        d.status,
        s.authority_level
    INTO parent_document
    FROM public.kb_documents AS d
    INNER JOIN public.kb_sources AS s
        ON s.id = d.source_id
    WHERE d.id = NEW.document_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION
            'Knowledge document % does not exist',
            NEW.document_id;
    END IF;

    IF TG_OP = 'UPDATE' THEN
        -- Content, embedding, and provenance-bearing chunk fields are immutable
        -- while the parent is approved. Move the document to in_review first.
        IF parent_document.status = 'approved'
           AND (
               OLD.document_id IS DISTINCT FROM NEW.document_id
               OR OLD.chunk_index IS DISTINCT FROM NEW.chunk_index
               OR OLD.heading_path IS DISTINCT FROM NEW.heading_path
               OR OLD.page_number IS DISTINCT FROM NEW.page_number
               OR OLD.text IS DISTINCT FROM NEW.text
               OR OLD.token_count IS DISTINCT FROM NEW.token_count
               OR OLD.language IS DISTINCT FROM NEW.language
               OR OLD.embedding IS DISTINCT FROM NEW.embedding
               OR OLD.embedding_model IS DISTINCT FROM NEW.embedding_model
               OR OLD.embedding_version IS DISTINCT FROM NEW.embedding_version
               OR OLD.content_hash IS DISTINCT FROM NEW.content_hash
           )
        THEN
            RAISE EXCEPTION
                'Approved chunk content and embeddings are protected; move the parent document to in_review first';
        END IF;

        -- A safety flag may be added at any time, but cannot be silently
        -- cleared while the parent document remains approved.
        IF parent_document.status = 'approved'
           AND (
               (OLD.safety_flagged AND NOT NEW.safety_flagged)
               OR (
                   OLD.safety_flags <> '[]'::jsonb
                   AND NEW.safety_flags = '[]'::jsonb
               )
           )
        THEN
            RAISE EXCEPTION
                'Safety flags on approved chunks cannot be cleared; move the parent document to in_review first';
        END IF;
    ELSE
        -- New chunks cannot be attached directly to an approved document.
        IF parent_document.status = 'approved' THEN
            RAISE EXCEPTION
                'Cannot insert chunks into an approved document';
        END IF;
    END IF;

    -- A chunk cannot be approved before its parent.
    IF NEW.status = 'approved'
       AND parent_document.status <> 'approved' THEN
        RAISE EXCEPTION
            'Cannot approve chunk while parent document is not approved';
    END IF;

    -- Approved parent documents may only contain approved, flagged,
    -- or retired chunks.
    IF parent_document.status = 'approved'
       AND NEW.status NOT IN ('approved', 'flagged', 'retired') THEN
        RAISE EXCEPTION
            'Chunks belonging to approved documents cannot return to draft or in_review directly';
    END IF;

    -- These fields are derived exclusively from the parent document/source.
    -- Reapply them on every insert/update to prevent metadata drift.
    NEW.domain := parent_document.domain;
    NEW.age_band_min := parent_document.age_band_min;
    NEW.age_band_max := parent_document.age_band_max;
    NEW.source_authority := parent_document.authority_level;

    -- Any safety flag blocks retrieval, regardless of how it was added.
    IF jsonb_array_length(NEW.safety_flags) > 0 THEN
        NEW.safety_flagged := TRUE;
    END IF;

    -- Manual status flagging is also treated as a safety flag.
    IF NEW.status = 'flagged' THEN
        NEW.safety_flagged := TRUE;
    END IF;

    IF NEW.safety_flagged THEN
        NEW.status := 'flagged';
    ELSIF parent_document.status <> 'approved'
       AND NEW.status <> 'retired' THEN
        NEW.status := parent_document.status;
    END IF;

    RETURN NEW;
END;
$$;
CREATE TRIGGER trg_kb_sync_chunk_metadata
BEFORE INSERT OR UPDATE
ON public.kb_chunks
FOR EACH ROW
EXECUTE FUNCTION public.kb_sync_chunk_metadata();
-- ============================================================
-- SECTION 6: DOCUMENT-TO-CHUNK METADATA SYNCHRONIZATION
-- ============================================================

CREATE OR REPLACE FUNCTION public.kb_sync_document_chunk_metadata()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    UPDATE public.kb_chunks AS c
    SET
        domain = NEW.domain,
        age_band_min = NEW.age_band_min,
        age_band_max = NEW.age_band_max,
        source_authority = s.authority_level
    FROM public.kb_sources AS s
    WHERE c.document_id = NEW.id
      AND s.id = NEW.source_id;

    RETURN NEW;
END;
$$;
CREATE TRIGGER trg_kb_sync_document_chunk_metadata
AFTER UPDATE OF source_id, domain, age_band_min, age_band_max
ON public.kb_documents
FOR EACH ROW
EXECUTE FUNCTION public.kb_sync_document_chunk_metadata();
-- ============================================================
-- SECTION 7: PROTECT SOURCE PROVENANCE
-- ============================================================

CREATE OR REPLACE FUNCTION public.kb_guard_source_metadata()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    IF (
        OLD.name IS DISTINCT FROM NEW.name
        OR OLD.publisher IS DISTINCT FROM NEW.publisher
        OR OLD.url IS DISTINCT FROM NEW.url
        OR OLD.authority_level IS DISTINCT FROM NEW.authority_level
        OR OLD.license_note IS DISTINCT FROM NEW.license_note
        OR OLD.default_language IS DISTINCT FROM NEW.default_language
        OR OLD.notes IS DISTINCT FROM NEW.notes
    )
    AND EXISTS (
        SELECT 1
        FROM public.kb_documents AS d
        WHERE d.source_id = OLD.id
          AND d.status = 'approved'
    ) THEN
        RAISE EXCEPTION
            'Source metadata used by approved documents is protected; move affected documents to in_review or retire them first';
    END IF;

    RETURN NEW;
END;
$$;
CREATE TRIGGER trg_kb_guard_source_metadata
BEFORE UPDATE
ON public.kb_sources
FOR EACH ROW
EXECUTE FUNCTION public.kb_guard_source_metadata();
-- ============================================================
-- SECTION 7A: SOURCE AUTHORITY SYNCHRONIZATION
-- ============================================================

CREATE OR REPLACE FUNCTION public.kb_sync_source_chunk_authority()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    IF OLD.authority_level IS DISTINCT FROM NEW.authority_level THEN
        UPDATE public.kb_chunks AS c
        SET source_authority = NEW.authority_level
        FROM public.kb_documents AS d
        WHERE c.document_id = d.id
          AND d.source_id = NEW.id;
    END IF;

    RETURN NEW;
END;
$$;
CREATE TRIGGER trg_kb_sync_source_chunk_authority
AFTER UPDATE OF authority_level
ON public.kb_sources
FOR EACH ROW
EXECUTE FUNCTION public.kb_sync_source_chunk_authority();
-- ============================================================
-- SECTION 8: DOCUMENT STATUS SYNCHRONIZATION
-- ============================================================

CREATE OR REPLACE FUNCTION public.kb_sync_document_chunk_status()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    IF OLD.status IS DISTINCT FROM NEW.status THEN

        IF NEW.status = 'flagged' THEN

            UPDATE public.kb_chunks
            SET
                status = 'flagged',
                safety_flagged = TRUE
            WHERE document_id = NEW.id;

        ELSIF NEW.status = 'approved' THEN

            -- Only chunks that completed review are promoted.
            -- Flagged and retired chunks remain unchanged.
            UPDATE public.kb_chunks
            SET status = 'approved'
            WHERE document_id = NEW.id
              AND status = 'in_review'
              AND safety_flagged = FALSE;

        ELSIF NEW.status = 'retired' THEN

            UPDATE public.kb_chunks
            SET status = 'retired'
            WHERE document_id = NEW.id
              AND status NOT IN ('flagged', 'retired');

        ELSIF NEW.status = 'in_review' THEN

            UPDATE public.kb_chunks
            SET status = 'in_review'
            WHERE document_id = NEW.id
              AND status IN ('draft', 'approved')
              AND safety_flagged = FALSE
              AND safety_flags = '[]'::jsonb;

        ELSIF NEW.status = 'draft' THEN

            UPDATE public.kb_chunks
            SET status = 'draft'
            WHERE document_id = NEW.id
              AND status IN ('in_review', 'approved')
              AND safety_flagged = FALSE
              AND safety_flags = '[]'::jsonb;

        END IF;

    END IF;

    RETURN NEW;
END;
$$;
CREATE TRIGGER trg_kb_sync_document_chunk_status
AFTER UPDATE OF status
ON public.kb_documents
FOR EACH ROW
EXECUTE FUNCTION public.kb_sync_document_chunk_status();
-- ============================================================
-- SECTION 9: DOCUMENT REVIEW HISTORY
-- ============================================================

CREATE OR REPLACE FUNCTION public.kb_log_document_status_change()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    IF OLD.status IS DISTINCT FROM NEW.status THEN
        INSERT INTO public.kb_review_log (
            document_id,
            from_status,
            to_status,
            reviewer_name,
            comment
        )
        VALUES (
            NEW.id,
            OLD.status,
            NEW.status,
            COALESCE(
                NULLIF(btrim(NEW.reviewer_name), ''),
                'System'
            ),
            NEW.review_comment
        );
    END IF;

    RETURN NEW;
END;
$$;
CREATE TRIGGER trg_kb_log_document_status_change
AFTER UPDATE OF status
ON public.kb_documents
FOR EACH ROW
EXECUTE FUNCTION public.kb_log_document_status_change();
-- ============================================================
-- SECTION 10: UPDATED TIMESTAMP
-- ============================================================

CREATE OR REPLACE FUNCTION public.kb_set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$;
CREATE TRIGGER trg_kb_documents_updated_at
BEFORE UPDATE
ON public.kb_documents
FOR EACH ROW
EXECUTE FUNCTION public.kb_set_updated_at();
-- ============================================================
-- SECTION 11: HYBRID VECTOR + KEYWORD RETRIEVAL
-- ============================================================

CREATE OR REPLACE FUNCTION public.match_kb_chunks(
    p_query_embedding VECTOR(384),
    p_query_text TEXT,
    p_match_count INTEGER DEFAULT 5,
    p_user_age_band TEXT DEFAULT NULL,
    p_filter_domain TEXT DEFAULT NULL,
    p_embedding_model_filter TEXT DEFAULT NULL,
    p_embedding_version_filter TEXT DEFAULT NULL
)
RETURNS TABLE (
    chunk_id UUID,
    document_id UUID,
    chunk_text TEXT,
    source_name TEXT,
    source_url TEXT,
    source_authority TEXT,
    document_title TEXT,
    document_version TEXT,
    domain TEXT,
    language TEXT,
    heading_path TEXT,
    page_number INTEGER,
    reviewer_name TEXT,
    vector_similarity DOUBLE PRECISION,
    keyword_score REAL,
    rrf_score DOUBLE PRECISION
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = pg_catalog, public
AS $$
    WITH age_filter AS (
        SELECT
            CASE
                WHEN p_user_age_band IS NULL
                  OR p_user_age_band = 'other' THEN 13
                WHEN p_user_age_band = '13-15' THEN 13
                WHEN p_user_age_band = '16-17' THEN 16
                WHEN p_user_age_band = '18-plus' THEN 18
                -- Explicit under-13 and unrecognized values fail closed.
                ELSE NULL
            END AS min_age,

            CASE
                WHEN p_user_age_band IS NULL
                  OR p_user_age_band = 'other' THEN 15
                WHEN p_user_age_band = '13-15' THEN 15
                WHEN p_user_age_band = '16-17' THEN 17
                WHEN p_user_age_band = '18-plus' THEN 25
                -- Explicit under-13 and unrecognized values fail closed.
                ELSE NULL
            END AS max_age
    ),

    vector_candidates AS (
        SELECT
            c.id AS chunk_id,

            (
                1 - (c.embedding <=> p_query_embedding)
            )::DOUBLE PRECISION AS vector_similarity,

            ROW_NUMBER() OVER (
                ORDER BY
                    c.embedding <=> p_query_embedding,
                    c.id
            ) AS vector_rank

        FROM public.kb_chunks AS c

        INNER JOIN public.kb_documents AS d
            ON d.id = c.document_id

        INNER JOIN public.kb_sources AS s
            ON s.id = d.source_id

        CROSS JOIN age_filter AS af

        WHERE
            p_query_embedding IS NOT NULL

            AND p_embedding_model_filter IS NOT NULL
            AND btrim(p_embedding_model_filter) <> ''

            AND p_embedding_version_filter IS NOT NULL
            AND btrim(p_embedding_version_filter) <> ''

            AND af.min_age IS NOT NULL
            AND af.max_age IS NOT NULL

            AND c.embedding IS NOT NULL

            AND c.embedding_model = p_embedding_model_filter
            AND c.embedding_version = p_embedding_version_filter

            AND c.status = 'approved'
            AND d.status = 'approved'
            AND c.safety_flagged = FALSE
            AND c.safety_flags = '[]'::jsonb
            AND d.safety_scan_status IN ('passed', 'reviewed')
            AND d.safety_flags = '[]'::jsonb

            AND d.age_band_min <= af.max_age
            AND d.age_band_max >= af.min_age

            AND c.age_band_min <= af.max_age
            AND c.age_band_max >= af.min_age

            AND (
                p_filter_domain IS NULL
                OR d.domain = p_filter_domain
            )

            AND (
                d.domain NOT IN (
                    'mental_health',
                    'puberty_body',
                    'sexual_reproductive_health'
                )
                OR s.authority_level = 'high'
                OR (
                    d.reviewer_name IS NOT NULL
                    AND btrim(d.reviewer_name) <> ''
                    AND d.review_comment IS NOT NULL
                    AND btrim(d.review_comment) <> ''
                )
            )

        ORDER BY c.embedding <=> p_query_embedding
        LIMIT 20
    ),

    keyword_candidates AS (
        SELECT
            c.id AS chunk_id,

            ts_rank_cd(
                c.search_vector,
                plainto_tsquery('simple', p_query_text)
            )::REAL AS keyword_score,

            ROW_NUMBER() OVER (
                ORDER BY
                    ts_rank_cd(
                        c.search_vector,
                        plainto_tsquery('simple', p_query_text)
                    ) DESC,
                    c.id
            ) AS keyword_rank

        FROM public.kb_chunks AS c

        INNER JOIN public.kb_documents AS d
            ON d.id = c.document_id

        INNER JOIN public.kb_sources AS s
            ON s.id = d.source_id

        CROSS JOIN age_filter AS af

        WHERE
            p_query_text IS NOT NULL
            AND btrim(p_query_text) <> ''

            AND af.min_age IS NOT NULL
            AND af.max_age IS NOT NULL

            AND c.search_vector IS NOT NULL

            AND c.search_vector @@
                plainto_tsquery('simple', p_query_text)

            AND c.status = 'approved'
            AND d.status = 'approved'
            AND c.safety_flagged = FALSE
            AND c.safety_flags = '[]'::jsonb
            AND d.safety_scan_status IN ('passed', 'reviewed')
            AND d.safety_flags = '[]'::jsonb

            AND d.age_band_min <= af.max_age
            AND d.age_band_max >= af.min_age

            AND c.age_band_min <= af.max_age
            AND c.age_band_max >= af.min_age

            AND (
                p_filter_domain IS NULL
                OR d.domain = p_filter_domain
            )

            AND (
                d.domain NOT IN (
                    'mental_health',
                    'puberty_body',
                    'sexual_reproductive_health'
                )
                OR s.authority_level = 'high'
                OR (
                    d.reviewer_name IS NOT NULL
                    AND btrim(d.reviewer_name) <> ''
                    AND d.review_comment IS NOT NULL
                    AND btrim(d.review_comment) <> ''
                )
            )

        ORDER BY
            ts_rank_cd(
                c.search_vector,
                plainto_tsquery('simple', p_query_text)
            ) DESC,
            c.id

        LIMIT 20
    ),

    combined_candidates AS (
        SELECT
            vc.chunk_id,
            vc.vector_rank,
            NULL::BIGINT AS keyword_rank,
            vc.vector_similarity,
            NULL::REAL AS keyword_score
        FROM vector_candidates AS vc

        UNION ALL

        SELECT
            kc.chunk_id,
            NULL::BIGINT AS vector_rank,
            kc.keyword_rank,
            NULL::DOUBLE PRECISION AS vector_similarity,
            kc.keyword_score
        FROM keyword_candidates AS kc
    ),

    fused_candidates AS (
        SELECT
            cc.chunk_id,

            MAX(cc.vector_similarity) AS vector_similarity,
            MAX(cc.keyword_score) AS keyword_score,

            SUM(
                CASE
                    WHEN cc.vector_rank IS NOT NULL
                    THEN 1.0 / (60.0 + cc.vector_rank)
                    ELSE 0.0
                END
                +
                CASE
                    WHEN cc.keyword_rank IS NOT NULL
                    THEN 1.0 / (60.0 + cc.keyword_rank)
                    ELSE 0.0
                END
            ) AS rrf_score

        FROM combined_candidates AS cc
        GROUP BY cc.chunk_id
    )

    SELECT
        c.id,
        d.id,
        c.text,
        s.name,
        s.url,
        s.authority_level,
        d.title,
        d.version,
        d.domain,
        c.language,
        c.heading_path,
        c.page_number,
        d.reviewer_name,
        fc.vector_similarity,
        fc.keyword_score,
        fc.rrf_score

    FROM fused_candidates AS fc

    INNER JOIN public.kb_chunks AS c
        ON c.id = fc.chunk_id

    INNER JOIN public.kb_documents AS d
        ON d.id = c.document_id

    INNER JOIN public.kb_sources AS s
        ON s.id = d.source_id

    WHERE c.status = 'approved'
      AND d.status = 'approved'
      AND c.safety_flagged = FALSE
      AND c.safety_flags = '[]'::jsonb
      AND d.safety_scan_status IN ('passed', 'reviewed')
      AND d.safety_flags = '[]'::jsonb

    ORDER BY
        fc.rrf_score DESC,
        c.id

    LIMIT LEAST(
        GREATEST(COALESCE(p_match_count, 5), 1),
        20
    );
$$;
-- ============================================================
-- SECTION 12: RPC PERMISSIONS
-- ============================================================

REVOKE ALL ON FUNCTION public.match_kb_chunks(
    VECTOR(384),
    TEXT,
    INTEGER,
    TEXT,
    TEXT,
    TEXT,
    TEXT
) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.match_kb_chunks(
    VECTOR(384),
    TEXT,
    INTEGER,
    TEXT,
    TEXT,
    TEXT,
    TEXT
) TO service_role;
-- ============================================================
-- SECTION 13: ROW-LEVEL SECURITY
-- ============================================================

ALTER TABLE public.kb_sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kb_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kb_chunks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kb_ingestion_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kb_review_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kb_retrieval_logs ENABLE ROW LEVEL SECURITY;
-- ============================================================
-- SECTION 14: RESTRICT DIRECT TABLE ACCESS
-- ============================================================

REVOKE ALL ON TABLE
    public.kb_sources,
    public.kb_documents,
    public.kb_chunks,
    public.kb_ingestion_runs,
    public.kb_review_log,
    public.kb_retrieval_logs
FROM PUBLIC, anon, authenticated;
-- ============================================================
-- SECTION 15: SERVICE ROLE ACCESS
-- ============================================================

GRANT SELECT, INSERT, UPDATE, DELETE
ON TABLE
    public.kb_sources,
    public.kb_documents,
    public.kb_chunks,
    public.kb_ingestion_runs,
    public.kb_review_log,
    public.kb_retrieval_logs
TO service_role;
-- ============================================================
-- SECTION 16: COMMIT
-- ============================================================

COMMIT;
