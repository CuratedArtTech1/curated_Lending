/*
  # Fix Security Issues

  1. Indexes
    - Add missing index for interest_rate_changes.created_by foreign key
    - Keep existing indexes as they provide value for query performance

  2. Function Security
    - Fix search_path for functions to prevent role mutable issues

  3. RLS Policies
    - Replace overly permissive "always true" policies with role-based policies
    - Admin role: full access to all operations
    - Underwriter role: read/write access but limited delete
    - Viewer role: read-only access

  4. Notes
    - Auth DB Connection Strategy: Must be changed in Supabase Dashboard (Project Settings > Database > Connection Pooling)
    - Leaked Password Protection: Must be enabled in Supabase Dashboard (Authentication > Providers > Email)
*/

-- =====================================================
-- 1. ADD MISSING INDEX FOR FOREIGN KEY
-- =====================================================

CREATE INDEX IF NOT EXISTS idx_interest_rate_changes_created_by
ON interest_rate_changes(created_by);

-- =====================================================
-- 2. FIX FUNCTION SEARCH PATHS
-- =====================================================

-- Calculate accrued interest function
DROP FUNCTION IF EXISTS calculate_accrued_interest(uuid, date, date);
CREATE OR REPLACE FUNCTION calculate_accrued_interest(
  p_loan_id uuid,
  p_start_date date,
  p_end_date date
)
RETURNS numeric
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_principal numeric;
  v_rate_type text;
  v_fixed_apr numeric;
  v_spread numeric;
  v_prime_rate numeric;
  v_current_apr numeric;
  v_days_diff integer;
  v_accrued numeric;
BEGIN
  SELECT principal, rate_type, fixed_apr, spread
  INTO v_principal, v_rate_type, v_fixed_apr, v_spread
  FROM loans
  WHERE id = p_loan_id;

  IF v_rate_type = 'fixed' THEN
    v_current_apr := v_fixed_apr;
  ELSE
    SELECT prime_rate INTO v_prime_rate FROM settings LIMIT 1;
    v_current_apr := v_prime_rate + v_spread;
  END IF;

  v_days_diff := p_end_date - p_start_date;
  v_accrued := (v_principal * v_current_apr / 100) * (v_days_diff / 365.0);

  RETURN ROUND(v_accrued, 2);
END;
$$;

-- Auto post interest for loan function
DROP FUNCTION IF EXISTS auto_post_interest_for_loan(uuid);
CREATE OR REPLACE FUNCTION auto_post_interest_for_loan(p_loan_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_loan loans%ROWTYPE;
  v_last_accrual date;
  v_today date;
  v_interest numeric;
BEGIN
  SELECT * INTO v_loan FROM loans WHERE id = p_loan_id AND status = 'active';

  IF NOT FOUND THEN
    RETURN;
  END IF;

  v_last_accrual := v_loan.last_accrual_date;
  v_today := CURRENT_DATE;

  IF v_last_accrual >= v_today THEN
    RETURN;
  END IF;

  v_interest := calculate_accrued_interest(p_loan_id, v_last_accrual, v_today);

  IF v_interest > 0 THEN
    INSERT INTO transactions (loan_id, date, type, amount, note)
    VALUES (p_loan_id, v_today, 'interest_due', v_interest, 'Auto-posted interest');

    UPDATE loans SET last_accrual_date = v_today WHERE id = p_loan_id;
  END IF;
END;
$$;

-- Auto post interest for all loans function
DROP FUNCTION IF EXISTS auto_post_interest_for_all_loans();
CREATE OR REPLACE FUNCTION auto_post_interest_for_all_loans()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_loan_id uuid;
BEGIN
  FOR v_loan_id IN SELECT id FROM loans WHERE status = 'active'
  LOOP
    PERFORM auto_post_interest_for_loan(v_loan_id);
  END LOOP;
END;
$$;

-- =====================================================
-- 3. FIX RLS POLICIES - REPLACE "ALWAYS TRUE" POLICIES
-- =====================================================

-- Helper function to check if user is admin
CREATE OR REPLACE FUNCTION is_admin()
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM user_profiles
    WHERE id = auth.uid()
    AND role = 'admin'
    AND is_active = true
  );
$$;

-- Helper function to check if user can write
CREATE OR REPLACE FUNCTION can_write()
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM user_profiles
    WHERE id = auth.uid()
    AND role IN ('admin', 'underwriter')
    AND is_active = true
  );
$$;

-- ARTWORKS TABLE
DROP POLICY IF EXISTS "Authenticated users can delete artworks" ON artworks;
DROP POLICY IF EXISTS "Authenticated users can insert artworks" ON artworks;
DROP POLICY IF EXISTS "Authenticated users can update artworks" ON artworks;

CREATE POLICY "Admins can delete artworks"
  ON artworks FOR DELETE
  TO authenticated
  USING (is_admin());

CREATE POLICY "Authorized users can insert artworks"
  ON artworks FOR INSERT
  TO authenticated
  WITH CHECK (can_write());

CREATE POLICY "Authorized users can update artworks"
  ON artworks FOR UPDATE
  TO authenticated
  USING (can_write())
  WITH CHECK (can_write());

-- ARTWORK_PROVENANCE TABLE
DROP POLICY IF EXISTS "Authenticated users can delete provenance" ON artwork_provenance;
DROP POLICY IF EXISTS "Authenticated users can insert provenance" ON artwork_provenance;
DROP POLICY IF EXISTS "Authenticated users can update provenance" ON artwork_provenance;

CREATE POLICY "Admins can delete provenance"
  ON artwork_provenance FOR DELETE
  TO authenticated
  USING (is_admin());

CREATE POLICY "Authorized users can insert provenance"
  ON artwork_provenance FOR INSERT
  TO authenticated
  WITH CHECK (can_write());

CREATE POLICY "Authorized users can update provenance"
  ON artwork_provenance FOR UPDATE
  TO authenticated
  USING (can_write())
  WITH CHECK (can_write());

-- ARTWORK_EXHIBITIONS TABLE
DROP POLICY IF EXISTS "Authenticated users can delete exhibitions" ON artwork_exhibitions;
DROP POLICY IF EXISTS "Authenticated users can insert exhibitions" ON artwork_exhibitions;
DROP POLICY IF EXISTS "Authenticated users can update exhibitions" ON artwork_exhibitions;

CREATE POLICY "Admins can delete exhibitions"
  ON artwork_exhibitions FOR DELETE
  TO authenticated
  USING (is_admin());

CREATE POLICY "Authorized users can insert exhibitions"
  ON artwork_exhibitions FOR INSERT
  TO authenticated
  WITH CHECK (can_write());

CREATE POLICY "Authorized users can update exhibitions"
  ON artwork_exhibitions FOR UPDATE
  TO authenticated
  USING (can_write())
  WITH CHECK (can_write());

-- ARTWORK_LITERATURE TABLE
DROP POLICY IF EXISTS "Authenticated users can delete literature" ON artwork_literature;
DROP POLICY IF EXISTS "Authenticated users can insert literature" ON artwork_literature;
DROP POLICY IF EXISTS "Authenticated users can update literature" ON artwork_literature;

CREATE POLICY "Admins can delete literature"
  ON artwork_literature FOR DELETE
  TO authenticated
  USING (is_admin());

CREATE POLICY "Authorized users can insert literature"
  ON artwork_literature FOR INSERT
  TO authenticated
  WITH CHECK (can_write());

CREATE POLICY "Authorized users can update literature"
  ON artwork_literature FOR UPDATE
  TO authenticated
  USING (can_write())
  WITH CHECK (can_write());

-- BORROWERS TABLE
DROP POLICY IF EXISTS "Authenticated users can delete borrowers" ON borrowers;
DROP POLICY IF EXISTS "Authenticated users can insert borrowers" ON borrowers;
DROP POLICY IF EXISTS "Authenticated users can update borrowers" ON borrowers;

CREATE POLICY "Admins can delete borrowers"
  ON borrowers FOR DELETE
  TO authenticated
  USING (is_admin());

CREATE POLICY "Authorized users can insert borrowers"
  ON borrowers FOR INSERT
  TO authenticated
  WITH CHECK (can_write());

CREATE POLICY "Authorized users can update borrowers"
  ON borrowers FOR UPDATE
  TO authenticated
  USING (can_write())
  WITH CHECK (can_write());

-- COI_RECORDS TABLE
DROP POLICY IF EXISTS "Authenticated users can delete coi_records" ON coi_records;
DROP POLICY IF EXISTS "Authenticated users can insert coi_records" ON coi_records;
DROP POLICY IF EXISTS "Authenticated users can update coi_records" ON coi_records;

CREATE POLICY "Admins can delete coi_records"
  ON coi_records FOR DELETE
  TO authenticated
  USING (is_admin());

CREATE POLICY "Authorized users can insert coi_records"
  ON coi_records FOR INSERT
  TO authenticated
  WITH CHECK (can_write());

CREATE POLICY "Authorized users can update coi_records"
  ON coi_records FOR UPDATE
  TO authenticated
  USING (can_write())
  WITH CHECK (can_write());

-- DOCUMENTS TABLE
DROP POLICY IF EXISTS "Authenticated users can delete documents" ON documents;
DROP POLICY IF EXISTS "Authenticated users can insert documents" ON documents;

CREATE POLICY "Admins can delete documents"
  ON documents FOR DELETE
  TO authenticated
  USING (is_admin());

CREATE POLICY "Authorized users can insert documents"
  ON documents FOR INSERT
  TO authenticated
  WITH CHECK (can_write());

-- LOANS TABLE
DROP POLICY IF EXISTS "Authenticated users can delete loans" ON loans;
DROP POLICY IF EXISTS "Authenticated users can insert loans" ON loans;
DROP POLICY IF EXISTS "Authenticated users can update loans" ON loans;

CREATE POLICY "Admins can delete loans"
  ON loans FOR DELETE
  TO authenticated
  USING (is_admin());

CREATE POLICY "Authorized users can insert loans"
  ON loans FOR INSERT
  TO authenticated
  WITH CHECK (can_write());

CREATE POLICY "Authorized users can update loans"
  ON loans FOR UPDATE
  TO authenticated
  USING (can_write())
  WITH CHECK (can_write());

-- LOAN_ARTWORKS TABLE
DROP POLICY IF EXISTS "Authenticated users can delete loan_artworks" ON loan_artworks;
DROP POLICY IF EXISTS "Authenticated users can insert loan_artworks" ON loan_artworks;

CREATE POLICY "Admins can delete loan_artworks"
  ON loan_artworks FOR DELETE
  TO authenticated
  USING (is_admin());

CREATE POLICY "Authorized users can insert loan_artworks"
  ON loan_artworks FOR INSERT
  TO authenticated
  WITH CHECK (can_write());

-- TRANSACTIONS TABLE
DROP POLICY IF EXISTS "Authenticated users can delete transactions" ON transactions;
DROP POLICY IF EXISTS "Authenticated users can insert transactions" ON transactions;

CREATE POLICY "Admins can delete transactions"
  ON transactions FOR DELETE
  TO authenticated
  USING (is_admin());

CREATE POLICY "Authorized users can insert transactions"
  ON transactions FOR INSERT
  TO authenticated
  WITH CHECK (can_write());

-- LENDER_FACILITIES TABLE
DROP POLICY IF EXISTS "Authenticated users can delete facilities" ON lender_facilities;
DROP POLICY IF EXISTS "Authenticated users can insert facilities" ON lender_facilities;
DROP POLICY IF EXISTS "Authenticated users can update facilities" ON lender_facilities;

CREATE POLICY "Admins can delete facilities"
  ON lender_facilities FOR DELETE
  TO authenticated
  USING (is_admin());

CREATE POLICY "Authorized users can insert facilities"
  ON lender_facilities FOR INSERT
  TO authenticated
  WITH CHECK (can_write());

CREATE POLICY "Authorized users can update facilities"
  ON lender_facilities FOR UPDATE
  TO authenticated
  USING (can_write())
  WITH CHECK (can_write());

-- FACILITY_TRANSACTIONS TABLE
DROP POLICY IF EXISTS "Users can delete facility transactions" ON facility_transactions;
DROP POLICY IF EXISTS "Users can insert facility transactions" ON facility_transactions;
DROP POLICY IF EXISTS "Users can update facility transactions" ON facility_transactions;

CREATE POLICY "Admins can delete facility transactions"
  ON facility_transactions FOR DELETE
  TO authenticated
  USING (is_admin());

CREATE POLICY "Authorized users can insert facility transactions"
  ON facility_transactions FOR INSERT
  TO authenticated
  WITH CHECK (can_write());

CREATE POLICY "Authorized users can update facility transactions"
  ON facility_transactions FOR UPDATE
  TO authenticated
  USING (can_write())
  WITH CHECK (can_write());

-- LOAN_TRANSFERS TABLE
DROP POLICY IF EXISTS "Users can delete loan transfers" ON loan_transfers;
DROP POLICY IF EXISTS "Users can insert loan transfers" ON loan_transfers;
DROP POLICY IF EXISTS "Users can update loan transfers" ON loan_transfers;

CREATE POLICY "Admins can delete loan transfers"
  ON loan_transfers FOR DELETE
  TO authenticated
  USING (is_admin());

CREATE POLICY "Authorized users can insert loan transfers"
  ON loan_transfers FOR INSERT
  TO authenticated
  WITH CHECK (can_write());

CREATE POLICY "Authorized users can update loan transfers"
  ON loan_transfers FOR UPDATE
  TO authenticated
  USING (can_write())
  WITH CHECK (can_write());

-- INTEREST_RATE_CHANGES TABLE
DROP POLICY IF EXISTS "Authenticated users can delete rate changes" ON interest_rate_changes;
DROP POLICY IF EXISTS "Authenticated users can insert rate changes" ON interest_rate_changes;
DROP POLICY IF EXISTS "Authenticated users can update rate changes" ON interest_rate_changes;

CREATE POLICY "Admins can delete rate changes"
  ON interest_rate_changes FOR DELETE
  TO authenticated
  USING (is_admin());

CREATE POLICY "Authorized users can insert rate changes"
  ON interest_rate_changes FOR INSERT
  TO authenticated
  WITH CHECK (can_write());

CREATE POLICY "Authorized users can update rate changes"
  ON interest_rate_changes FOR UPDATE
  TO authenticated
  USING (can_write())
  WITH CHECK (can_write());

-- SETTINGS TABLE
DROP POLICY IF EXISTS "Authenticated users can update settings" ON settings;

CREATE POLICY "Admins can update settings"
  ON settings FOR UPDATE
  TO authenticated
  USING (is_admin())
  WITH CHECK (is_admin());

-- CHANGE_LOGS TABLE
DROP POLICY IF EXISTS "Users can insert change logs" ON change_logs;

CREATE POLICY "Authorized users can insert change logs"
  ON change_logs FOR INSERT
  TO authenticated
  WITH CHECK (can_write());

-- STATEMENT_DELIVERIES TABLE
DROP POLICY IF EXISTS "Users can insert statement deliveries" ON statement_deliveries;
DROP POLICY IF EXISTS "Users can update statement deliveries" ON statement_deliveries;

CREATE POLICY "Authorized users can insert statement deliveries"
  ON statement_deliveries FOR INSERT
  TO authenticated
  WITH CHECK (can_write());

CREATE POLICY "Authorized users can update statement deliveries"
  ON statement_deliveries FOR UPDATE
  TO authenticated
  USING (can_write())
  WITH CHECK (can_write());