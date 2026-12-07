-- Track when and how a host payout was transferred (admin marks payouts as paid).
ALTER TABLE payouts ADD COLUMN paid_at TIMESTAMPTZ;
ALTER TABLE payouts ADD COLUMN reference TEXT;
ALTER TABLE payouts ADD COLUMN updated_at TIMESTAMPTZ NOT NULL DEFAULT now();
CREATE UNIQUE INDEX payouts_booking_uniq ON payouts (booking_id);
CREATE INDEX payouts_status_idx ON payouts (status);
CREATE TRIGGER payouts_updated BEFORE UPDATE ON payouts FOR EACH ROW EXECUTE FUNCTION set_updated_at();
