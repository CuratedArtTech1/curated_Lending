/*
  # Add 'draft' Status to Loans

  1. Changes
    - Allow 'draft' as a valid loan status
    - Draft loans are work-in-progress that haven't been deployed yet
    - Only 'active' loans should count toward facility utilization

  2. Purpose
    - Distinguish between draft loans (being built) and active loans (deployed)
    - Improve accuracy of reporting and metrics
*/

-- Drop existing check constraint if it exists
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_constraint 
    WHERE conname = 'loans_status_check'
  ) THEN
    ALTER TABLE loans DROP CONSTRAINT loans_status_check;
  END IF;
END $$;

-- Add new check constraint with 'draft' status
ALTER TABLE loans ADD CONSTRAINT loans_status_check 
  CHECK (status IN ('draft', 'active', 'paid_off', 'defaulted'));

-- Update existing loans with loan_name containing "Draft" to have draft status
UPDATE loans 
SET status = 'draft' 
WHERE loan_name LIKE '%Draft%' 
AND status = 'active' 
AND principal = 0;