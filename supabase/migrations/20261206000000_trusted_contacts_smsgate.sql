-- Extend users and emergency_contacts for Trusted Contact Management,
-- Explicit SMS Consent, and Safety Alert Audit Logging.
-- Non-destructive migration: preserves all existing rows and accounts.

ALTER TABLE users
    ADD COLUMN IF NOT EXISTS sms_alerts_enabled BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS share_first_name_in_alerts BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS sms_consent_timestamp TIMESTAMP WITH TIME ZONE;

ALTER TABLE emergency_contacts
    ADD COLUMN IF NOT EXISTS full_name TEXT,
    ADD COLUMN IF NOT EXISTS notes TEXT,
    ADD COLUMN IF NOT EXISTS is_authorized BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS authorized_alert_levels JSONB NOT NULL DEFAULT '[]'::jsonb,
    ADD COLUMN IF NOT EXISTS consent_timestamp TIMESTAMP WITH TIME ZONE,
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now());

-- Update relationship constraint to support all 6 trusted contact categories
ALTER TABLE emergency_contacts DROP CONSTRAINT IF EXISTS emergency_contacts_relationship_check;
ALTER TABLE emergency_contacts
    ADD CONSTRAINT emergency_contacts_relationship_check
    CHECK (relationship IN ('Guardian', 'Parent', 'Friend', 'Sibling', 'Mentor', 'Psychiatrist', 'Other'));

-- Audit log for privacy-preserving SMS safety alerts (no chat transcripts stored)
CREATE TABLE IF NOT EXISTS safety_alert_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    session_id UUID,
    risk_level TEXT NOT NULL,
    risk_category TEXT NOT NULL,
    contact_id UUID,
    contact_relationship TEXT,
    masked_phone TEXT,
    alert_reason TEXT,
    gateway_message_id TEXT,
    delivery_status TEXT NOT NULL,
    error_detail TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_safety_alert_logs_user_created
    ON safety_alert_logs (user_id, created_at DESC);
