/*
  # Add year field to artworks table
  
  1. Changes
    - Add `year` column to artworks table for storing the creation year/date of artwork
    - This will be used for fact sheet generation instead of created_at timestamp
*/

ALTER TABLE artworks
ADD COLUMN IF NOT EXISTS year text DEFAULT '';
