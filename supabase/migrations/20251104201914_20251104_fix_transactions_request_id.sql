/*
  # Fix transactions table - ensure request_id column exists

  1. Changes
    - Add request_id column to transactions if it doesn't exist
    - This field is used to track related transaction groups
*/

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'transactions' AND column_name = 'request_id'
  ) THEN
    ALTER TABLE transactions ADD COLUMN request_id text;
  END IF;
END $$;

-- Create index for request_id lookups
CREATE INDEX IF NOT EXISTS idx_transactions_request_id ON transactions(request_id);
