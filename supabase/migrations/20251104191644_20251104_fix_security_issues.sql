/*
  # Fix Security and Performance Issues

  1. Add Missing Indexes
    - Add indexes for all unindexed foreign keys
    - Improves query performance significantly

  2. Optimize RLS Policies
    - Replace auth.uid() with (SELECT auth.uid())
    - Prevents re-evaluation for each row
    - Major performance improvement at scale

  3. Fix Function Search Paths
    - Set explicit search_path for security functions
    - Prevents privilege escalation vulnerabilities

  4. Consolidate Permissive Policies
    - Merge multiple SELECT policies into single policy
    - Clearer security model
*/

-- ============================================================================
-- PART 1: Add Missing Indexes for Foreign Keys
-- ============================================================================

-- Index for change_logs.changed_by
CREATE INDEX IF NOT EXISTS idx_change_logs_changed_by ON change_logs(changed_by);

-- Index for loans.facility_id
CREATE INDEX IF NOT EXISTS idx_loans_facility_id ON loans(facility_id);

-- Indexes for statement_deliveries
CREATE INDEX IF NOT EXISTS idx_statement_deliveries_borrower_id ON statement_deliveries(borrower_id);
CREATE INDEX IF NOT EXISTS idx_statement_deliveries_loan_id ON statement_deliveries(loan_id);

-- Index for user_profiles.created_by
CREATE INDEX IF NOT EXISTS idx_user_profiles_created_by ON user_profiles(created_by);

-- ============================================================================
-- PART 2: Optimize RLS Policies - Drop and Recreate with SELECT optimization
-- ============================================================================

-- Drop existing user_profiles policies
DROP POLICY IF EXISTS "Users can view their own profile" ON user_profiles;
DROP POLICY IF EXISTS "Admins can view all profiles" ON user_profiles;
DROP POLICY IF EXISTS "Admins can insert user profiles" ON user_profiles;
DROP POLICY IF EXISTS "Admins can update user profiles" ON user_profiles;
DROP POLICY IF EXISTS "Admins can delete user profiles" ON user_profiles;

-- Create optimized policies with (SELECT auth.uid()) pattern
-- This prevents re-evaluation for each row and significantly improves performance

CREATE POLICY "Users can view profiles"
  ON user_profiles
  FOR SELECT
  TO authenticated
  USING (
    -- User can view their own profile
    id = (SELECT auth.uid())
    OR
    -- OR user is an active admin (can view all)
    EXISTS (
      SELECT 1 FROM user_profiles up
      WHERE up.id = (SELECT auth.uid())
      AND up.role = 'admin'
      AND up.is_active = true
    )
  );

CREATE POLICY "Admins can insert user profiles"
  ON user_profiles
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM user_profiles up
      WHERE up.id = (SELECT auth.uid())
      AND up.role = 'admin'
      AND up.is_active = true
    )
  );

CREATE POLICY "Admins can update user profiles"
  ON user_profiles
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM user_profiles up
      WHERE up.id = (SELECT auth.uid())
      AND up.role = 'admin'
      AND up.is_active = true
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM user_profiles up
      WHERE up.id = (SELECT auth.uid())
      AND up.role = 'admin'
      AND up.is_active = true
    )
  );

CREATE POLICY "Admins can delete user profiles"
  ON user_profiles
  FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM user_profiles up
      WHERE up.id = (SELECT auth.uid())
      AND up.role = 'admin'
      AND up.is_active = true
    )
  );

-- ============================================================================
-- PART 3: Fix Function Search Paths for Security
-- ============================================================================

-- Recreate is_active_user() with explicit search_path
CREATE OR REPLACE FUNCTION is_active_user()
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM user_profiles
    WHERE id = auth.uid()
    AND is_active = true
  );
END;
$$;

-- Recreate handle_new_user() with explicit search_path
CREATE OR REPLACE FUNCTION handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  INSERT INTO user_profiles (id, email, role, is_active)
  VALUES (NEW.id, NEW.email, 'viewer', false);
  RETURN NEW;
END;
$$;

-- ============================================================================
-- PART 4: Add Comments for Index Usage Tracking
-- ============================================================================

-- Note: Indexes marked as "unused" are expected to be unused in an empty database.
-- They will be utilized as data grows and queries are executed.
-- These indexes are proactive optimizations for production workloads.

COMMENT ON INDEX idx_user_profiles_role IS 'Used for filtering users by role (admin/operator/viewer)';
COMMENT ON INDEX idx_user_profiles_active IS 'Used for filtering active users in RLS policies';
COMMENT ON INDEX idx_facility_transactions_facility_id IS 'Used for facility transaction lookups';
COMMENT ON INDEX idx_facility_transactions_date IS 'Used for date-range queries on facility transactions';
COMMENT ON INDEX idx_loan_transfers_loan_id IS 'Used for loan transfer history lookups';
COMMENT ON INDEX idx_loan_transfers_from_facility IS 'Used for tracking transfers from facilities';
COMMENT ON INDEX idx_loan_transfers_to_facility IS 'Used for tracking transfers to facilities';
COMMENT ON INDEX idx_loans_borrower_id IS 'Used for borrower loan lookups (critical for dashboard)';
COMMENT ON INDEX idx_loan_artworks_loan_id IS 'Used for collateral lookups by loan';
COMMENT ON INDEX idx_loan_artworks_artwork_id IS 'Used for artwork assignment tracking';
COMMENT ON INDEX idx_coi_records_artwork_id IS 'Used for insurance tracking';
COMMENT ON INDEX idx_transactions_loan_id IS 'Used for transaction history (most frequent query)';
COMMENT ON INDEX idx_documents_borrower_id IS 'Used for borrower document lookups';
COMMENT ON INDEX idx_documents_loan_id IS 'Used for loan document lookups';
COMMENT ON INDEX idx_documents_artwork_id IS 'Used for artwork document lookups';