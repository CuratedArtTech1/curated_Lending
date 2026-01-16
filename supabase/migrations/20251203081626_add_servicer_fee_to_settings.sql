/*
  # Add Servicer Fee to Settings

  1. Changes
    - Add `servicer_fee_bps` column to settings table
    - This represents the loan servicer's fee in basis points (bps)
    - Default value is 100 bps (1.0%)
    - Used to calculate servicer compensation on interest income

  2. Notes
    - Servicer fee is typically charged as a percentage of interest collected
    - Will be used in lender income statement calculations
*/

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'settings' AND column_name = 'servicer_fee_bps'
  ) THEN
    ALTER TABLE settings ADD COLUMN servicer_fee_bps numeric DEFAULT 100;
  END IF;
END $$;