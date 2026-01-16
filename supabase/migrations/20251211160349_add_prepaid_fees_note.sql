/*
  # Add prepaid fees note field

  1. Changes
    - Add `prepaid_fees_note` (text) to loans table
      - Optional field to describe what the prepaid fees are for
      - Will be displayed on the proceeds schedule PDF

  2. Security
    - No RLS changes needed (inherits existing loan table policies)
*/

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'loans' AND column_name = 'prepaid_fees_note'
  ) THEN
    ALTER TABLE loans ADD COLUMN prepaid_fees_note text DEFAULT '';
  END IF;
END $$;
