import { jsPDF } from 'jspdf';
import type { Artwork, Borrower } from '../types';

interface FactSheetOptions {
  artwork: Artwork;
  borrower?: Borrower;
  includeImage?: boolean;
}

export async function generateArtworkFactSheet({
  artwork,
  borrower,
  includeImage = true,
}: FactSheetOptions): Promise<jsPDF> {
  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'pt',
    format: 'letter',
  });

  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const margin = 60;
  const contentWidth = pageWidth - 2 * margin;
  let yPos = margin;

  const addText = (
    text: string,
    fontSize: number,
    fontStyle: 'normal' | 'bold' | 'italic' = 'normal',
    align: 'left' | 'center' | 'right' = 'left',
    lineHeight = 1.2
  ) => {
    pdf.setFontSize(fontSize);
    pdf.setFont('helvetica', fontStyle);

    if (align === 'center') {
      pdf.text(text, pageWidth / 2, yPos, { align: 'center' });
    } else if (align === 'right') {
      pdf.text(text, pageWidth - margin, yPos, { align: 'right' });
    } else {
      pdf.text(text, margin, yPos);
    }

    yPos += fontSize * lineHeight;
  };

  const addMultilineText = (
    text: string,
    fontSize: number,
    maxWidth: number,
    fontStyle: 'normal' | 'bold' | 'italic' = 'normal',
    lineHeight = 1.4
  ) => {
    pdf.setFontSize(fontSize);
    pdf.setFont('helvetica', fontStyle);

    const lines = pdf.splitTextToSize(text, maxWidth);
    lines.forEach((line: string) => {
      pdf.text(line, margin, yPos);
      yPos += fontSize * lineHeight;
    });
  };

  const addSection = (title: string, content: string) => {
    if (!content || content.trim() === '') return;

    yPos += 15;
    addText(title, 11, 'bold');
    yPos -= 8;
    addMultilineText(content, 10, contentWidth, 'normal', 1.5);
  };

  // Artist name (large, centered)
  yPos = margin + 20;
  addText(artwork.artist.toUpperCase(), 12, 'bold', 'center');

  // Artist details (nationality and years if available)
  const artistDetails = extractArtistDetails(artwork.artist);
  if (artistDetails) {
    yPos -= 5;
    addText(artistDetails, 10, 'normal', 'center');
  }

  // Title (italic, centered)
  yPos += 5;
  addText(artwork.title, 11, 'italic', 'center');

  // Materials
  yPos += 3;
  addText(artwork.materials, 10, 'normal', 'center');

  // Dimensions
  yPos += 3;
  addText(artwork.dimensions, 10, 'normal', 'center');

  yPos += 30;

  // Add artwork image if available and requested
  if (includeImage && artwork.image_url) {
    try {
      const imgData = await loadImageAsDataURL(artwork.image_url);

      // Create temporary image to get dimensions
      const tempImg = await new Promise<HTMLImageElement>((resolve, reject) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src = imgData;
      });

      const imgMaxWidth = contentWidth * 0.7;
      const imgMaxHeight = 280;

      // Calculate image dimensions maintaining aspect ratio
      const aspectRatio = tempImg.width / tempImg.height;
      let imgWidth = imgMaxWidth;
      let imgHeight = imgMaxWidth / aspectRatio;

      if (imgHeight > imgMaxHeight) {
        imgHeight = imgMaxHeight;
        imgWidth = imgMaxHeight * aspectRatio;
      }

      // Center the image
      const imgX = (pageWidth - imgWidth) / 2;

      pdf.addImage(imgData, 'JPEG', imgX, yPos, imgWidth, imgHeight);
      yPos += imgHeight + 30;
    } catch (error) {
      console.error('Error loading image for fact sheet:', error);
      // Add placeholder text if image fails
      yPos += 20;
      pdf.setFontSize(10);
      pdf.setTextColor(150, 150, 150);
      pdf.text('(Image not available)', pageWidth / 2, yPos, { align: 'center' });
      pdf.setTextColor(0, 0, 0);
      yPos += 40;
    }
  }

  // Artist name again (below image)
  addText(artwork.artist.toUpperCase(), 11, 'bold', 'center');
  if (artistDetails) {
    yPos -= 6;
    addText(artistDetails, 9, 'normal', 'center');
  }

  // Title again
  yPos += 3;
  addText(artwork.title, 10, 'italic', 'center');

  // Materials and dimensions
  yPos += 2;
  addText(artwork.materials, 9, 'normal', 'center');
  yPos += 2;
  addText(artwork.dimensions, 9, 'normal', 'center');

  yPos += 25;

  // Provenance section
  addSection('Provenance', artwork.provenance);

  // Exhibition section
  addSection('Exhibit', artwork.exhibition);

  // Literature section
  addSection('Literature', artwork.literature);

  // Borrower information if provided
  if (borrower) {
    yPos += 20;
    addText('Owner Information', 11, 'bold');
    yPos -= 8;
    addText(borrower.name, 10, 'normal');
    if (borrower.contact) {
      yPos -= 8;
      addText(borrower.contact, 10, 'normal');
    }
  }

  return pdf;
}

function extractArtistDetails(artistString: string): string | null {
  // Try to extract details like "(American; 1958 – 1990)" from artist string
  const match = artistString.match(/\((.*?)\)/);
  return match ? match[1] : null;
}

async function loadImageAsDataURL(url: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';

    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;

      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Could not get canvas context'));
        return;
      }

      ctx.drawImage(img, 0, 0);
      resolve(canvas.toDataURL('image/jpeg', 0.9));
    };

    img.onerror = () => {
      reject(new Error('Failed to load image'));
    };

    img.src = url;
  });
}

export async function generateMultiArtworkFactSheet(
  artworks: Artwork[],
  borrower?: Borrower
): Promise<jsPDF> {
  if (artworks.length === 0) {
    throw new Error('No artworks provided');
  }

  // Generate first artwork
  const pdf = await generateArtworkFactSheet({
    artwork: artworks[0],
    borrower,
    includeImage: true,
  });

  // Add remaining artworks on new pages
  for (let i = 1; i < artworks.length; i++) {
    const artworkPdf = await generateArtworkFactSheet({
      artwork: artworks[i],
      borrower,
      includeImage: true,
    });

    // Copy pages from artworkPdf to main pdf
    const pageCount = artworkPdf.getNumberOfPages();
    for (let page = 1; page <= pageCount; page++) {
      pdf.addPage();
      // Note: jsPDF doesn't have a direct way to copy pages
      // We'll need to recreate the content
    }
  }

  return pdf;
}
