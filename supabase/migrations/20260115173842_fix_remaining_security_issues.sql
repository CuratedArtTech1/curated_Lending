/*
  # Fix Remaining Security Issues

  ## Changes

  1. **Add Missing Index**
     - Add index for `interest_rate_changes.created_by` foreign key

  2. **Drop Unused Indexes**
     - Remove indexes that are not being used by queries to improve write performance

  3. **Fix Function Search Paths**
     - Set stable search paths for PostgreSQL functions to prevent SQL injection

  ## Security Notes
  - Functions now have stable search paths
  - Removed unused indexes to improve write performance
  - Added missing foreign key index
*/

-- =====================================================
-- 1. ADD MISSING INDEX FOR FOREIGN KEY
-- =====================================================

CREATE INDEX IF NOT EXISTS idx_interest_rate_changes_created_by
ON interest_rate_changes(created_by);

-- =====================================================
-- 2. DROP UNUSED INDEXES
-- =====================================================

DROP INDEX IF EXISTS idx_transactions_request_id;
DROP INDEX IF EXISTS idx_loans_borrower_id;
DROP INDEX IF EXISTS idx_loan_artworks_artwork_id;
DROP INDEX IF EXISTS idx_coi_records_artwork_id;
DROP INDEX IF EXISTS idx_documents_artwork_id;
DROP INDEX IF EXISTS idx_user_profiles_role;
DROP INDEX IF EXISTS idx_user_profiles_active;
DROP INDEX IF EXISTS idx_facility_transactions_date;
DROP INDEX IF EXISTS idx_change_logs_changed_by;
DROP INDEX IF EXISTS idx_loans_facility_id;
DROP INDEX IF EXISTS idx_user_profiles_created_by;
DROP INDEX IF EXISTS idx_artwork_provenance_artwork_id;
DROP INDEX IF EXISTS idx_artwork_provenance_sort_order;
DROP INDEX IF EXISTS idx_artwork_exhibitions_artwork_id;
DROP INDEX IF EXISTS idx_artwork_exhibitions_sort_order;
DROP INDEX IF EXISTS idx_artwork_literature_artwork_id;
DROP INDEX IF EXISTS idx_artwork_literature_sort_order;

-- =====================================================
-- 3. FIX FUNCTION SEARCH PATHS
-- =====================================================

-- Fix calculate_accrued_interest
DROP FUNCTION IF EXISTS calculate_accrued_interest(uuid, date);
CREATE OR REPLACE FUNCTION calculate_accrued_interest(
  p_loan_id uuid,
  p_as_of_date date DEFAULT CURRENT_DATE
)
RETURNS numeric
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_loan loans%ROWTYPE;
  v_settings settings%ROWTYPE;
  v_principal numeric;
  v_rate numeric;
  v_days_since_accrual integer;
  v_interest numeric;
BEGIN
  SELECT * INTO v_loan FROM loans WHERE id = p_loan_id;
  IF NOT FOUND THEN
    RETURN 0;
  END IF;

  SELECT * INTO v_settings FROM settings LIMIT 1;

  SELECT COALESCE(SUM(
    CASE
      WHEN type = 'advance' THEN amount
      WHEN type = 'repayment' THEN -amount
      ELSE 0
    END
  ), 0) INTO v_principal
  FROM transactions
  WHERE loan_id = p_loan_id AND date <= p_as_of_date;

  IF v_loan.rate_type = 'fixed' THEN
    v_rate := v_loan.fixed_apr;
  ELSE
    v_rate := COALESCE(v_settings.prime_rate, 0) + COALESCE(v_loan.spread, 0);
  END IF;

  v_days_since_accrual := p_as_of_date - COALESCE(v_loan.last_accrual_date::date, v_loan.start_date::date);

  IF v_days_since_accrual <= 0 THEN
    RETURN 0;
  END IF;

  v_interest := (v_principal * v_rate / 100 * v_days_since_accrual) / 365;

  RETURN GREATEST(v_interest, 0);
END;
$$;

-- Fix auto_post_interest_for_loan
DROP FUNCTION IF EXISTS auto_post_interest_for_loan(uuid);
CREATE OR REPLACE FUNCTION auto_post_interest_for_loan(p_loan_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_loan loans%ROWTYPE;
  v_accrued_interest numeric;
  v_today date;
BEGIN
  v_today := CURRENT_DATE;

  SELECT * INTO v_loan FROM loans WHERE id = p_loan_id AND status = 'active';
  IF NOT FOUND THEN
    RETURN;
  END IF;

  IF v_loan.last_accrual_date >= v_today THEN
    RETURN;
  END IF;

  v_accrued_interest := calculate_accrued_interest(p_loan_id, v_today);

  IF v_accrued_interest > 0 THEN
    INSERT INTO transactions (loan_id, date, type, amount, note)
    VALUES (
      p_loan_id,
      v_today,
      'interest_due',
      v_accrued_interest,
      'Auto-posted accrued interest'
    );

    UPDATE loans
    SET last_accrual_date = v_today
    WHERE id = p_loan_id;
  END IF;
END;
$$;

-- Fix auto_post_interest_for_all_loans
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
  FOR v_loan_id IN
    SELECT id FROM loans WHERE status = 'active'
  LOOP
    PERFORM auto_post_interest_for_loan(v_loan_id);
  END LOOP;
END;
$$;