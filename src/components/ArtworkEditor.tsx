import React, { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { Button, Label, Input } from './UI';
import { Upload, X, File, Download, Eye } from 'lucide-react';
import { generateArtworkFactSheet } from '../lib/artworkFactSheet';
import type { Artwork, Borrower, Document } from '../types';

interface ArtworkEditorProps {
  artwork: Artwork | null;
  borrower?: Borrower;
  onSave: () => void;
  onCancel: () => void;
}

export const ArtworkEditor: React.FC<ArtworkEditorProps> = ({
  artwork,
  borrower,
  onSave,
  onCancel,
}) => {
  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [dimensions, setDimensions] = useState('');
  const [materials, setMaterials] = useState('');
  const [appraisedValue, setAppraisedValue] = useState('');
  const [owner, setOwner] = useState(borrower?.id || '');
  const [location, setLocation] = useState('');
  const [provenance, setProvenance] = useState('');
  const [exhibition, setExhibition] = useState('');
  const [literature, setLiterature] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string>('');
  const [documents, setDocuments] = useState<Document[]>([]);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (artwork) {
      setTitle(artwork.title);
      setArtist(artwork.artist);
      setDimensions(artwork.dimensions);
      setMaterials(artwork.materials);
      setAppraisedValue(artwork.appraised_value.toString());
      setOwner(artwork.owner);
      setLocation(artwork.location);
      setProvenance(artwork.provenance || '');
      setExhibition(artwork.exhibition || '');
      setLiterature(artwork.literature || '');
      setImageUrl(artwork.image_url || '');
      setImagePreview(artwork.image_url || '');
      loadDocuments();
    }
  }, [artwork]);

  const loadDocuments = async () => {
    if (!artwork) return;

    const { data } = await supabase
      .from('documents')
      .select('*')
      .eq('artwork_id', artwork.id)
      .order('uploaded_at', { ascending: false });

    if (data) setDocuments(data);
  };

  const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setImageFile(file);

    // Create preview
    const reader = new FileReader();
    reader.onload = () => {
      setImagePreview(reader.result as string);
    };
    reader.readAsDataURL(file);
  };

  const uploadImage = async (): Promise<string | null> => {
    if (!imageFile || !artwork) return null;

    const fileExt = imageFile.name.split('.').pop();
    const fileName = `${artwork.id}_${Date.now()}.${fileExt}`;
    const filePath = `${fileName}`;

    const { error: uploadError } = await supabase.storage
      .from('artwork-images')
      .upload(filePath, imageFile, {
        cacheControl: '3600',
        upsert: true,
      });

    if (uploadError) {
      console.error('Image upload error:', uploadError);
      return null;
    }

    const { data } = supabase.storage
      .from('artwork-images')
      .getPublicUrl(filePath);

    return data.publicUrl;
  };

  const handleDocumentUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !artwork) return;

    setUploading(true);

    try {
      const fileExt = file.name.split('.').pop();
      const fileName = `${artwork.id}_${Date.now()}.${fileExt}`;
      const filePath = `${fileName}`;

      const { error: uploadError } = await supabase.storage
        .from('artwork-documents')
        .upload(filePath, file);

      if (uploadError) throw uploadError;

      const { data: urlData } = supabase.storage
        .from('artwork-documents')
        .getPublicUrl(filePath);

      const { error: dbError } = await supabase
        .from('documents')
        .insert({
          artwork_id: artwork.id,
          name: file.name,
          type: file.type,
          storage_path: filePath,
          size: file.size,
        });

      if (dbError) throw dbError;

      await loadDocuments();
      alert('Document uploaded successfully!');
    } catch (error: any) {
      alert(`Error uploading document: ${error.message}`);
    } finally {
      setUploading(false);
    }
  };

  const handleDeleteDocument = async (doc: Document) => {
    if (!confirm(`Delete ${doc.name}?`)) return;

    const { error: storageError } = await supabase.storage
      .from('artwork-documents')
      .remove([doc.storage_path]);

    if (storageError) {
      alert(`Error deleting file: ${storageError.message}`);
      return;
    }

    const { error: dbError } = await supabase
      .from('documents')
      .delete()
      .eq('id', doc.id);

    if (dbError) {
      alert(`Error deleting record: ${dbError.message}`);
      return;
    }

    await loadDocuments();
  };

  const handleDownloadDocument = async (doc: Document) => {
    const { data, error } = await supabase.storage
      .from('artwork-documents')
      .download(doc.storage_path);

    if (error || !data) {
      alert('Error downloading file');
      return;
    }

    const url = URL.createObjectURL(data);
    const a = document.createElement('a');
    a.href = url;
    a.download = doc.name;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSave = async () => {
    if (!title || !artist) {
      alert('Title and Artist are required');
      return;
    }

    setSaving(true);

    try {
      let finalImageUrl = imageUrl;

      // Upload new image if selected
      if (imageFile) {
        const uploadedUrl = await uploadImage();
        if (uploadedUrl) {
          finalImageUrl = uploadedUrl;
        }
      }

      const payload = {
        title,
        artist,
        dimensions,
        materials,
        appraised_value: parseFloat(appraisedValue) || 0,
        owner,
        location,
        provenance,
        exhibition,
        literature,
        image_url: finalImageUrl,
        updated_at: new Date().toISOString(),
      };

      if (artwork) {
        // Update existing
        const { error } = await supabase
          .from('artworks')
          .update(payload)
          .eq('id', artwork.id);

        if (error) throw error;
      } else {
        // Create new
        const { data, error } = await supabase
          .from('artworks')
          .insert(payload)
          .select()
          .single();

        if (error) throw error;

        // If new image, upload it with the new artwork ID
        if (imageFile && data) {
          const fileExt = imageFile.name.split('.').pop();
          const fileName = `${data.id}_${Date.now()}.${fileExt}`;
          const filePath = `${fileName}`;

          await supabase.storage
            .from('artwork-images')
            .upload(filePath, imageFile);

          const { data: urlData } = supabase.storage
            .from('artwork-images')
            .getPublicUrl(filePath);

          await supabase
            .from('artworks')
            .update({ image_url: urlData.publicUrl })
            .eq('id', data.id);
        }
      }

      alert('Artwork saved successfully!');
      onSave();
    } catch (error: any) {
      alert(`Error saving artwork: ${error.message}`);
    } finally {
      setSaving(false);
    }
  };

  const handleGenerateFactSheet = async () => {
    if (!artwork) {
      alert('Please save the artwork first');
      return;
    }

    try {
      const pdf = await generateArtworkFactSheet({
        artwork: {
          ...artwork,
          title,
          artist,
          dimensions,
          materials,
          appraised_value: parseFloat(appraisedValue) || 0,
          provenance,
          exhibition,
          literature,
          image_url: imagePreview || imageUrl,
        },
        borrower,
        includeImage: true,
      });

      pdf.save(`${artist}_${title}_Fact_Sheet.pdf`);
    } catch (error: any) {
      alert(`Error generating fact sheet: ${error.message}`);
    }
  };

  return (
    <div className="bg-white rounded-2xl shadow p-6 border border-gray-100">
      <h2 className="text-lg font-semibold mb-4">
        {artwork ? 'Edit Artwork' : 'New Artwork'}
      </h2>

      <div className="space-y-4">
        {/* Image Upload */}
        <div>
          <Label>Artwork Image</Label>
          {imagePreview && (
            <div className="mb-3 relative">
              <img
                src={imagePreview}
                alt="Preview"
                className="w-full max-w-md h-auto rounded-lg border"
              />
              <button
                onClick={() => {
                  setImagePreview('');
                  setImageFile(null);
                  setImageUrl('');
                }}
                className="absolute top-2 right-2 bg-red-600 text-white p-1 rounded-full hover:bg-red-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}
          <label className="flex items-center gap-2 px-4 py-2 border border-gray-300 rounded-xl cursor-pointer hover:bg-gray-50 w-fit">
            <Upload className="w-4 h-4" />
            <span className="text-sm">{imagePreview ? 'Change Image' : 'Upload Image'}</span>
            <input
              type="file"
              accept="image/*"
              onChange={handleImageSelect}
              className="hidden"
            />
          </label>
        </div>

        {/* Basic Info */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <Label>Title *</Label>
            <Input value={title} onChange={(e) => setTitle(e.target.value)} />
          </div>
          <div>
            <Label>Artist * (e.g., "KEITH HARING (American; 1958 – 1990)")</Label>
            <Input value={artist} onChange={(e) => setArtist(e.target.value)} />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <Label>Materials</Label>
            <Input value={materials} onChange={(e) => setMaterials(e.target.value)} />
          </div>
          <div>
            <Label>Dimensions</Label>
            <Input value={dimensions} onChange={(e) => setDimensions(e.target.value)} />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <Label>Appraised Value</Label>
            <Input
              type="number"
              value={appraisedValue}
              onChange={(e) => setAppraisedValue(e.target.value)}
            />
          </div>
          <div>
            <Label>Location</Label>
            <Input value={location} onChange={(e) => setLocation(e.target.value)} />
          </div>
        </div>

        {/* Provenance Details */}
        <div>
          <Label>Provenance</Label>
          <textarea
            value={provenance}
            onChange={(e) => setProvenance(e.target.value)}
            className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            rows={4}
            placeholder="Tony Shafrazi Gallery, New York&#10;Acquired by the present owner from the above in 1988&#10;Sothebys, September 24th 2014..."
          />
        </div>

        <div>
          <Label>Exhibition History</Label>
          <textarea
            value={exhibition}
            onChange={(e) => setExhibition(e.target.value)}
            className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            rows={3}
            placeholder="Düsseldorf, Galerie Hans Mayer, Keith Haring: Paintings and Sculptures, August - October 1988..."
          />
        </div>

        <div>
          <Label>Literature</Label>
          <textarea
            value={literature}
            onChange={(e) => setLiterature(e.target.value)}
            className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            rows={3}
            placeholder="Exh. Cat., San Francisco, de Young Museum, Keith Haring: The Political Line..."
          />
        </div>

        {/* Documents Section */}
        {artwork && (
          <div>
            <div className="flex items-center justify-between mb-2">
              <Label>Supporting Documents</Label>
              <label className="flex items-center gap-2 px-3 py-1 text-sm border border-gray-300 rounded-lg cursor-pointer hover:bg-gray-50">
                <Upload className="w-3 h-3" />
                Upload Document
                <input
                  type="file"
                  onChange={handleDocumentUpload}
                  className="hidden"
                  disabled={uploading}
                />
              </label>
            </div>

            <div className="space-y-2">
              {documents.map((doc) => (
                <div
                  key={doc.id}
                  className="flex items-center justify-between p-3 border rounded-lg hover:bg-gray-50"
                >
                  <div className="flex items-center gap-2">
                    <File className="w-4 h-4 text-gray-600" />
                    <span className="text-sm">{doc.name}</span>
                    <span className="text-xs text-gray-500">
                      ({(doc.size / 1024).toFixed(0)} KB)
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => handleDownloadDocument(doc)}
                      className="p-1 hover:bg-gray-200 rounded"
                    >
                      <Download className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => handleDeleteDocument(doc)}
                      className="p-1 hover:bg-red-100 rounded text-red-600"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
              {documents.length === 0 && (
                <p className="text-sm text-gray-500 text-center py-4">
                  No documents uploaded yet
                </p>
              )}
            </div>
          </div>
        )}

        {/* Actions */}
        <div className="flex gap-2 pt-4">
          <Button onClick={handleSave} disabled={saving}>
            {saving ? 'Saving...' : 'Save Artwork'}
          </Button>
          {artwork && (
            <Button onClick={handleGenerateFactSheet} className="bg-green-600 hover:bg-green-700">
              <Download className="w-4 h-4 mr-2" />
              Generate Fact Sheet
            </Button>
          )}
          <Button onClick={onCancel} className="bg-gray-500 hover:bg-gray-600">
            Cancel
          </Button>
        </div>
      </div>
    </div>
  );
};
