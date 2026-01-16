/*
  # Add Prime Rate Override to Loans

  ## Description
  This migration adds the ability to store a prime rate override on loans,
  allowing each loan to track its own prime rate at the time of creation
  and enabling prime rate adjustments throughout the loan lifecycle.

  ## Changes
  1. Add `prime_rate_bps` column to loans table
     - Stores the prime rate (in basis points) that was in effect when the loan was created/deployed
     - This allows historical accuracy when prime rate changes in settings
  
  2. Add `spread_bps` column to loans table
     - Stores the spread (in basis points) over prime
     - More precise than the existing spread column (which is numeric percentage)
  
  3. Add `prime_rate_override_bps` column to loans table  
     - Allows manual override of the prime rate for specific loans
     - Useful when a loan needs a different prime rate than the system default

  ## Important Notes
  - The existing `spread` column remains for backward compatibility
  - When calculating interest, use prime_rate_override_bps if set, otherwise use prime_rate_bps
  - Interest rate changes should be tracked in the interest_rate_changes table
*/

-- Add prime_rate_bps column to store the prime rate at loan creation
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'loans' AND column_name = 'prime_rate_bps'
  ) THEN
    ALTER TABLE loans ADD COLUMN prime_rate_bps integer;
  END IF;
END $$;

-- Add spread_bps column for more precise spread tracking
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'loans' AND column_name = 'spread_bps'
  ) THEN
    ALTER TABLE loans ADD COLUMN spread_bps integer;
  END IF;
END $$;

-- Add prime_rate_override_bps column for manual overrides
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'loans' AND column_name = 'prime_rate_override_bps'
  ) THEN
    ALTER TABLE loans ADD COLUMN prime_rate_override_bps integer;
  END IF;
END $$;