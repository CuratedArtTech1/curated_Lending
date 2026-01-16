/*
  # Create Documents Storage Bucket

  1. Storage Bucket
    - Create 'documents' bucket for storing borrower and loan documents
    - Set file size limit to 50MB
    - Allow specific file types (PDF, images, documents)
    - Enable public access for authenticated users

  2. Security
    - Bucket is created with appropriate permissions
    - Works with existing storage policies from previous migration
*/

-- Create the documents bucket if it doesn't exist
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'documents',
  'documents',
  false,
  52428800, -- 50MB in bytes
  ARRAY[
    'application/pdf',
    'image/jpeg',
    'image/jpg',
    'image/png',
    'image/gif',
    'image/webp',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'text/plain',
    'text/csv'
  ]
)
ON CONFLICT (id) DO NOTHING;