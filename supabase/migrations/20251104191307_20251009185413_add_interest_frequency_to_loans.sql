/*
  # Add interest frequency column to loans
*/

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'loans' AND column_name = 'interest_frequency') THEN
    ALTER TABLE loans ADD COLUMN interest_frequency text DEFAULT 'monthly' CHECK (interest_frequency IN ('monthly', 'quarterly'));
  END IF;
END $$;