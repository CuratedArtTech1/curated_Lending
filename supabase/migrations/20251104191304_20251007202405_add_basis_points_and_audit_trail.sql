/*
  # Add basis points columns and audit trail
*/

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'settings' AND column_name = 'prime_rate_bps') THEN
    ALTER TABLE settings ADD COLUMN prime_rate_bps numeric DEFAULT 725;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'settings' AND column_name = 'default_origination_fee_bps') THEN
    ALTER TABLE settings ADD COLUMN default_origination_fee_bps numeric DEFAULT 200;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'settings' AND column_name = 'currency') THEN
    ALTER TABLE settings ADD COLUMN currency text DEFAULT 'USD';
  END IF;
  
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'loans' AND column_name = 'version') THEN
    ALTER TABLE loans ADD COLUMN version integer DEFAULT 1;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'loans' AND column_name = 'interest_rate_bps') THEN
    ALTER TABLE loans ADD COLUMN interest_rate_bps numeric;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'loans' AND column_name = 'interest_rate_override_bps') THEN
    ALTER TABLE loans ADD COLUMN interest_rate_override_bps numeric;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'loans' AND column_name = 'ltv_pct') THEN
    ALTER TABLE loans ADD COLUMN ltv_pct numeric DEFAULT 0;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'loans' AND column_name = 'ltv_override_pct') THEN
    ALTER TABLE loans ADD COLUMN ltv_override_pct numeric;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'loans' AND column_name = 'principal_cents') THEN
    ALTER TABLE loans ADD COLUMN principal_cents numeric;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'loans' AND column_name = 'principal_override_cents') THEN
    ALTER TABLE loans ADD COLUMN principal_override_cents numeric;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'loans' AND column_name = 'prepaid_interest_months') THEN
    ALTER TABLE loans ADD COLUMN prepaid_interest_months integer DEFAULT 0;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'loans' AND column_name = 'prepaid_fees_cents') THEN
    ALTER TABLE loans ADD COLUMN prepaid_fees_cents numeric DEFAULT 0;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'loans' AND column_name = 'origination_fee_bps') THEN
    ALTER TABLE loans ADD COLUMN origination_fee_bps numeric;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'loans' AND column_name = 'origination_fee_override_bps') THEN
    ALTER TABLE loans ADD COLUMN origination_fee_override_bps numeric;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'loans' AND column_name = 'origination_fee_cents') THEN
    ALTER TABLE loans ADD COLUMN origination_fee_cents numeric;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'loans' AND column_name = 'projected_funding_cents') THEN
    ALTER TABLE loans ADD COLUMN projected_funding_cents numeric;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'loans' AND column_name = 'override_reason') THEN
    ALTER TABLE loans ADD COLUMN override_reason text DEFAULT '';
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS change_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_type text NOT NULL,
  entity_id text NOT NULL,
  field text NOT NULL,
  before jsonb,
  after jsonb,
  reason text DEFAULT '',
  changed_by uuid REFERENCES auth.users(id),
  changed_at timestamptz DEFAULT now()
);

ALTER TABLE change_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can view change logs" ON change_logs FOR SELECT TO authenticated USING (true);
CREATE POLICY "Users can insert change logs" ON change_logs FOR INSERT TO authenticated WITH CHECK (true);