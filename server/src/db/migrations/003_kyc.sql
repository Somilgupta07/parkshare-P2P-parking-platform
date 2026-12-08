-- Host ID verification. The document is stored privately in the database (never served as a public file).
-- Only the LAST 4 characters of the ID number are stored, never the full number.
CREATE TABLE kyc_submissions (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  doc_type         TEXT NOT NULL CHECK (doc_type IN ('aadhaar', 'pan', 'driving_license', 'voter_id', 'passport')),
  id_last4         TEXT NOT NULL CHECK (id_last4 ~ '^[A-Za-z0-9]{4}$'),
  full_name        TEXT NOT NULL,
  file_name        TEXT,
  mime             TEXT NOT NULL,
  size             INT NOT NULL,
  data             BYTEA NOT NULL,
  status           TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  rejection_reason TEXT,
  reviewed_by      UUID REFERENCES users(id),
  reviewed_at      TIMESTAMPTZ,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX kyc_user_idx ON kyc_submissions (user_id, created_at DESC);
CREATE INDEX kyc_status_idx ON kyc_submissions (status);
-- a user can have only one submission waiting for review
CREATE UNIQUE INDEX kyc_one_pending ON kyc_submissions (user_id) WHERE status = 'pending';
