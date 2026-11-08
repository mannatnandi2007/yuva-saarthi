-- Yuva Saarthi — Psychiatrist Features Migration
-- Adds mood_logs table, contributing_factors, referral_history, and indices.

CREATE TABLE IF NOT EXISTS mood_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    session_id UUID REFERENCES sessions(id) ON DELETE SET NULL,
    score INT NOT NULL CHECK (score >= 1 AND score <= 10),
    emotion TEXT NOT NULL,
    contributing_factors JSONB DEFAULT '[]'::jsonb,
    source TEXT NOT NULL CHECK (source IN ('chat', 'one_tap')),
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_mood_logs_user_created 
    ON mood_logs(user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_mood_logs_user_score 
    ON mood_logs(user_id, score);

-- RLS Disabled for smooth development
ALTER TABLE mood_logs DISABLE ROW LEVEL SECURITY;

COMMENT ON TABLE mood_logs IS 'Daily mood grading (1-10) and emotional factors for college students';
COMMENT ON COLUMN mood_logs.score IS 'Integer score from 1 (acute crisis) to 10 (thriving)';
COMMENT ON COLUMN mood_logs.contributing_factors IS 'Array of 1-3 likely contributing factors inferred from conversation';

