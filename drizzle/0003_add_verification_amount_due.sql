-- Store the server-calculated service price separately from the amount actually charged.
-- Existing rows default to 0 because their original expected price cannot be reconstructed safely.
ALTER TABLE verification_requests
  ADD COLUMN IF NOT EXISTS amount_due_kobo integer NOT NULL DEFAULT 0;
