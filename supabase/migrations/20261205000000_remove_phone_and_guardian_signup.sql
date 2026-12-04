-- Make phone optional on users so signup no longer requires phone or guardian/emergency contacts
ALTER TABLE users
    ALTER COLUMN phone DROP NOT NULL;
