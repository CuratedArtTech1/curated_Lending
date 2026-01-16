/*
  # Add Artwork Images and Enhanced Provenance Data

  1. New Columns for artworks table
    - `image_url` (text) - Primary artwork image URL
    - `provenance` (text) - Full provenance history
    - `exhibition` (text) - Exhibition history
    - `literature` (text) - Literature references

  2. Create Storage Buckets
    - `artwork-images` - For artwork photos
    - `artwork-documents` - For provenance, appraisals, condition reports, etc.

  3. Storage Policies
    - Authenticated users can upload, view, update, and delete files
*/

-- Add new columns to artworks table
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'artworks' AND column_name = 'image_url') THEN
    ALTER TABLE artworks ADD COLUMN image_url text DEFAULT '';
  END IF;
  
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'artworks' AND column_name = 'provenance') THEN
    ALTER TABLE artworks ADD COLUMN provenance text DEFAULT '';
  END IF;
  
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'artworks' AND column_name = 'exhibition') THEN
    ALTER TABLE artworks ADD COLUMN exhibition text DEFAULT '';
  END IF;
  
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'artworks' AND column_name = 'literature') THEN
    ALTER TABLE artworks ADD COLUMN literature text DEFAULT '';
  END IF;
END $$;

-- Create storage buckets (using storage.buckets)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES 
  ('artwork-images', 'artwork-images', true, 10485760, ARRAY['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif']),
  ('artwork-documents', 'artwork-documents', false, 52428800, ARRAY['application/pdf', 'image/jpeg', 'image/jpg', 'image/png', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'])
ON CONFLICT (id) DO NOTHING;

-- Storage policies for artwork-images bucket
CREATE POLICY "Authenticated users can upload artwork images"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (bucket_id = 'artwork-images');

CREATE POLICY "Anyone can view artwork images"
ON storage.objects FOR SELECT
TO public
USING (bucket_id = 'artwork-images');

CREATE POLICY "Authenticated users can update artwork images"
ON storage.objects FOR UPDATE
TO authenticated
USING (bucket_id = 'artwork-images')
WITH CHECK (bucket_id = 'artwork-images');

CREATE POLICY "Authenticated users can delete artwork images"
ON storage.objects FOR DELETE
TO authenticated
USING (bucket_id = 'artwork-images');

-- Storage policies for artwork-documents bucket
CREATE POLICY "Authenticated users can upload artwork documents"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (bucket_id = 'artwork-documents');

CREATE POLICY "Authenticated users can view artwork documents"
ON storage.objects FOR SELECT
TO authenticated
USING (bucket_id = 'artwork-documents');

CREATE POLICY "Authenticated users can update artwork documents"
ON storage.objects FOR UPDATE
TO authenticated
USING (bucket_id = 'artwork-documents')
WITH CHECK (bucket_id = 'artwork-documents');

CREATE POLICY "Authenticated users can delete artwork documents"
ON storage.objects FOR DELETE
TO authenticated
USING (bucket_id = 'artwork-documents');