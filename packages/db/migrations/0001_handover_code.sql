-- Handover verification code.
-- Printed on the slip; a public /api/verify/:code page confirms the slip is
-- genuine without exposing any personal data.

ALTER TABLE claims ADD COLUMN IF NOT EXISTS handover_code TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS claims_handover_code_key
  ON claims (handover_code) WHERE handover_code IS NOT NULL;

-- Backfill any claim approved before this migration existed.
UPDATE claims
SET handover_code = upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8))
WHERE status = 'Approved' AND handover_code IS NULL;
