/*
  # Add Statement Delivery Tracking

  1. New Tables
    - `statement_deliveries` - tracks when statements/invoices are sent

  2. Settings Updates
    - Add auto-send and scheduling columns
*/

CREATE TABLE IF NOT EXISTS statement_deliveries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  loan_id uuid REFERENCES loans(id) ON DELETE CASCADE,
  borrower_id uuid REFERENCES borrowers(id) ON DELETE CASCADE,
  delivery_date date NOT NULL DEFAULT CURRENT_DATE,
  delivery_type text NOT NULL CHECK (delivery_type IN ('monthly_statement', 'interest_invoice')),
  email text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('sent', 'failed', 'pending')),
  error_message text,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE statement_deliveries ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can read statement deliveries" ON statement_deliveries FOR SELECT TO authenticated USING (true);
CREATE POLICY "Users can insert statement deliveries" ON statement_deliveries FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "Users can update statement deliveries" ON statement_deliveries FOR UPDATE TO authenticated USING (true) WITH CHECK (true);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'settings' AND column_name = 'auto_send_monthly_statements') THEN
    ALTER TABLE settings ADD COLUMN auto_send_monthly_statements boolean DEFAULT false;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'settings' AND column_name = 'statement_day_of_month') THEN
    ALTER TABLE settings ADD COLUMN statement_day_of_month integer DEFAULT 1 CHECK (statement_day_of_month >= 1 AND statement_day_of_month <= 28);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'settings' AND column_name = 'from_email') THEN
    ALTER TABLE settings ADD COLUMN from_email text;
  END IF;
END $$;