-- ============================================================
-- PHASE 3 CORRECTION: PROTECT APPROVED KB CONTENT
-- Local corrective migration
-- ============================================================

-- 1. Strengthen chunk protection when moving between documents.
CREATE OR REPLACE FUNCTION public.kb_sync_chunk_metadata()
RETURNS trigger
LANGUAGE plpgsql
AS $function$
DECLARE
    parent_document RECORD;
    old_parent_status TEXT;
BEGIN
    IF TG_OP = 'UPDATE'
       AND OLD.document_id IS DISTINCT FROM NEW.document_id THEN

        SELECT d.status
        INTO old_parent_status
        FROM public.kb_documents AS d
        WHERE d.id = OLD.document_id;

        IF FOUND AND old_parent_status = 'approved' THEN
            RAISE EXCEPTION
                'Cannot move a chunk out of an approved document; move the parent document to in_review first';
        END IF;
    END IF;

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
        IF parent_document.status = 'approved' THEN
            RAISE EXCEPTION
                'Cannot insert chunks into an approved document';
        END IF;
    END IF;

    IF NEW.status = 'approved'
       AND parent_document.status <> 'approved' THEN
        RAISE EXCEPTION
            'Cannot approve chunk while parent document is not approved';
    END IF;

    IF parent_document.status = 'approved'
       AND NEW.status NOT IN ('approved', 'flagged', 'retired') THEN
        RAISE EXCEPTION
            'Chunks belonging to approved documents cannot return to draft or in_review directly';
    END IF;

    NEW.domain := parent_document.domain;
    NEW.age_band_min := parent_document.age_band_min;
    NEW.age_band_max := parent_document.age_band_max;
    NEW.source_authority := parent_document.authority_level;

    IF jsonb_array_length(NEW.safety_flags) > 0 THEN
        NEW.safety_flagged := TRUE;
    END IF;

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
$function$;
-- 2. Prevent direct deletion of chunks belonging to approved documents.
CREATE OR REPLACE FUNCTION public.kb_guard_approved_chunk_delete()
RETURNS trigger
LANGUAGE plpgsql
AS $function$
DECLARE
    parent_status TEXT;
BEGIN
    SELECT d.status
    INTO parent_status
    FROM public.kb_documents AS d
    WHERE d.id = OLD.document_id;

    IF FOUND AND parent_status = 'approved' THEN
        RAISE EXCEPTION
            'Cannot delete a chunk belonging to an approved document; move the parent document to in_review or retire it first';
    END IF;

    RETURN OLD;
END;
$function$;
DROP TRIGGER IF EXISTS trg_kb_guard_approved_chunk_delete
ON public.kb_chunks;
CREATE TRIGGER trg_kb_guard_approved_chunk_delete
BEFORE DELETE ON public.kb_chunks
FOR EACH ROW
EXECUTE FUNCTION public.kb_guard_approved_chunk_delete();
-- 3. Prevent deleting an approved document and cascading away its chunks.
CREATE OR REPLACE FUNCTION public.kb_guard_approved_document_delete()
RETURNS trigger
LANGUAGE plpgsql
AS $function$
BEGIN
    IF OLD.status = 'approved' THEN
        RAISE EXCEPTION
            'Cannot delete an approved knowledge document; retire it or move it to in_review first';
    END IF;

    RETURN OLD;
END;
$function$;
DROP TRIGGER IF EXISTS trg_kb_guard_approved_document_delete
ON public.kb_documents;
CREATE TRIGGER trg_kb_guard_approved_document_delete
BEFORE DELETE ON public.kb_documents
FOR EACH ROW
EXECUTE FUNCTION public.kb_guard_approved_document_delete();
-- ============================================================
-- END CORRECTIVE MIGRATION
-- ============================================================;
