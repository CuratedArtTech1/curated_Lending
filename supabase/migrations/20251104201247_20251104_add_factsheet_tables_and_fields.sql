/*
  # Add Artwork Fact Sheet System

  1. New Columns for artworks table
    - `factsheet_image_path` (text) - Storage path for fact sheet hero image
    - `factsheet_notes` (text) - Optional notes/condition/internal info
    - `dimensions_text` (text) - Formatted dimensions display text

  2. New Tables
    - `artwork_provenance` - Provenance history entries
    - `artwork_exhibitions` - Exhibition history entries
    - `artwork_literature` - Literature reference entries

  3. Security
    - Enable RLS on all new tables
    - Add policies for authenticated users

  Note: All changes use IF NOT EXISTS / DO $$ blocks for idempotency
*/

-- Add new columns to artworks table
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'artworks' AND column_name = 'factsheet_image_path') THEN
    ALTER TABLE artworks ADD COLUMN factsheet_image_path text DEFAULT '';
  END IF;
  
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'artworks' AND column_name = 'factsheet_notes') THEN
    ALTER TABLE artworks ADD COLUMN factsheet_notes text DEFAULT '';
  END IF;
  
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'artworks' AND column_name = 'dimensions_text') THEN
    ALTER TABLE artworks ADD COLUMN dimensions_text text DEFAULT '';
  END IF;
END $$;

-- Create artwork_provenance table
CREATE TABLE IF NOT EXISTS artwork_provenance (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  artwork_id uuid REFERENCES artworks(id) ON DELETE CASCADE NOT NULL,
  entry_text text NOT NULL,
  sort_order int DEFAULT 0,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- Create artwork_exhibitions table
CREATE TABLE IF NOT EXISTS artwork_exhibitions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  artwork_id uuid REFERENCES artworks(id) ON DELETE CASCADE NOT NULL,
  entry_text text NOT NULL,
  sort_order int DEFAULT 0,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- Create artwork_literature table
CREATE TABLE IF NOT EXISTS artwork_literature (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  artwork_id uuid REFERENCES artworks(id) ON DELETE CASCADE NOT NULL,
  entry_text text NOT NULL,
  sort_order int DEFAULT 0,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- Enable RLS on new tables
ALTER TABLE artwork_provenance ENABLE ROW LEVEL SECURITY;
ALTER TABLE artwork_exhibitions ENABLE ROW LEVEL SECURITY;
ALTER TABLE artwork_literature ENABLE ROW LEVEL SECURITY;

-- Policies for artwork_provenance
CREATE POLICY "Authenticated users can view provenance"
ON artwork_provenance FOR SELECT
TO authenticated
USING (true);

CREATE POLICY "Authenticated users can insert provenance"
ON artwork_provenance FOR INSERT
TO authenticated
WITH CHECK (true);

CREATE POLICY "Authenticated users can update provenance"
ON artwork_provenance FOR UPDATE
TO authenticated
USING (true)
WITH CHECK (true);

CREATE POLICY "Authenticated users can delete provenance"
ON artwork_provenance FOR DELETE
TO authenticated
USING (true);

-- Policies for artwork_exhibitions
CREATE POLICY "Authenticated users can view exhibitions"
ON artwork_exhibitions FOR SELECT
TO authenticated
USING (true);

CREATE POLICY "Authenticated users can insert exhibitions"
ON artwork_exhibitions FOR INSERT
TO authenticated
WITH CHECK (true);

CREATE POLICY "Authenticated users can update exhibitions"
ON artwork_exhibitions FOR UPDATE
TO authenticated
USING (true)
WITH CHECK (true);

CREATE POLICY "Authenticated users can delete exhibitions"
ON artwork_exhibitions FOR DELETE
TO authenticated
USING (true);

-- Policies for artwork_literature
CREATE POLICY "Authenticated users can view literature"
ON artwork_literature FOR SELECT
TO authenticated
USING (true);

CREATE POLICY "Authenticated users can insert literature"
ON artwork_literature FOR INSERT
TO authenticated
WITH CHECK (true);

CREATE POLICY "Authenticated users can update literature"
ON artwork_literature FOR UPDATE
TO authenticated
USING (true)
WITH CHECK (true);

CREATE POLICY "Authenticated users can delete literature"
ON artwork_literature FOR DELETE
TO authenticated
USING (true);

-- Create indexes for better query performance
CREATE INDEX IF NOT EXISTS idx_artwork_provenance_artwork_id ON artwork_provenance(artwork_id);
CREATE INDEX IF NOT EXISTS idx_artwork_provenance_sort_order ON artwork_provenance(artwork_id, sort_order);

CREATE INDEX IF NOT EXISTS idx_artwork_exhibitions_artwork_id ON artwork_exhibitions(artwork_id);
CREATE INDEX IF NOT EXISTS idx_artwork_exhibitions_sort_order ON artwork_exhibitions(artwork_id, sort_order);

CREATE INDEX IF NOT EXISTS idx_artwork_literature_artwork_id ON artwork_literature(artwork_id);
CREATE INDEX IF NOT EXISTS idx_artwork_literature_sort_order ON artwork_literature(artwork_id, sort_order);