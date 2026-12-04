-- ============================================================================
-- Yuva Saarthi — Share Summary Links Migration
-- Stores user-generated shareable summary snapshots with expiration & revocation
-- ============================================================================

CREATE TABLE IF NOT EXISTS shared_summaries (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    session_id UUID REFERENCES sessions(id) ON DELETE SET NULL,
    title TEXT,
    summary_text TEXT NOT NULL CHECK (char_length(summary_text) >= 1 AND char_length(summary_text) <= 10000),
    expires_at TIMESTAMP WITH TIME ZONE,
    revoked BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_shared_summaries_user
    ON shared_summaries(user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_shared_summaries_expires
    ON shared_summaries(expires_at);

-- RLS Disabled for smooth local development (matching existing tables)
ALTER TABLE shared_summaries DISABLE ROW LEVEL SECURITY;
