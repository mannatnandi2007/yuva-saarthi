-- Yuvaa Saarthi: Alert compatibility migration

BEGIN;
ALTER TABLE alert_attempts
    DROP CONSTRAINT IF EXISTS alert_attempts_channel_check;
ALTER TABLE alert_attempts
    ADD CONSTRAINT alert_attempts_channel_check
    CHECK (channel IN (
        'call',
        'sms',
        'sms_fast2sms',
        'telegram',
        'email'
    ));
ALTER TABLE alert_attempts
    DROP CONSTRAINT IF EXISTS alert_attempts_outcome_check;
ALTER TABLE alert_attempts
    ADD CONSTRAINT alert_attempts_outcome_check
    CHECK (outcome IN (
        'answered',
        'no_answer',
        'declined',
        'invalid_number',
        'sent',
        'failed'
    ));
COMMIT;
