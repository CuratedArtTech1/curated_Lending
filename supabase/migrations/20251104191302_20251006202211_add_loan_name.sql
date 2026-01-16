/*
  # Add loan_name column to loans table
*/

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'loans' AND column_name = 'loan_name') THEN
    ALTER TABLE loans ADD COLUMN loan_name text DEFAULT '';
  END IF;
END $$;