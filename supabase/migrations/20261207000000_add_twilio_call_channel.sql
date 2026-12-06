BEGIN;

ALTER TABLE public.alert_attempts
    DROP CONSTRAINT IF EXISTS alert_attempts_channel_check;

ALTER TABLE public.alert_attempts
    ADD CONSTRAINT alert_attempts_channel_check
    CHECK (channel IN (
        'call',
        'twilio_call',
        'sms',
        'sms_fast2sms',
        'telegram',
        'email'
    ));

COMMIT;
