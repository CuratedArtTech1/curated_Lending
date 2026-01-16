import { jsPDF } from 'jspdf';
import type { Artwork, Borrower, ArtworkProvenance, ArtworkExhibition, ArtworkLiterature } from '../types';

interface ProfessionalFactSheetData {
  artwork: Artwork;
  borrower?: Borrower;
  provenance?: ArtworkProvenance[];
  exhibitions?: ArtworkExhibition[];
  literature?: ArtworkLiterature[];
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

    img.onerror = () => reject(new Error('Failed to load image'));
    img.src = url;
  });
}

export async function generateProfessionalFactSheet(data: ProfessionalFactSheetData): Promise<jsPDF> {
  const { artwork, borrower, provenance = [], exhibitions = [], literature = [] } = data;

  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'in',
    format: 'letter',
  });

  const pageWidth = 8.5;
  const pageHeight = 11;
  const marginTop = 0.75;
  const marginBottom = 0.75;
  const marginLeft = 0.7;
  const marginRight = 0.7;
  const contentWidth = pageWidth - marginLeft - marginRight;

  let yPos = marginTop;

  // HEADER (NO LOGO - text only, right-aligned)
  pdf.setFontSize(14);
  pdf.setFont('helvetica', 'bold');
  pdf.text('FACT SHEET', pageWidth - marginRight, yPos, { align: 'right' });

  yPos += 0.2;
  pdf.setFontSize(9);
  pdf.setFont('helvetica', 'italic');
  const today = new Date().toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  });
  pdf.text(today, pageWidth - marginRight, yPos, { align: 'right' });

  yPos += 0.3;
  pdf.setDrawColor(229, 231, 235);
  pdf.setLineWidth(0.01);
  pdf.line(marginLeft, yPos, pageWidth - marginRight, yPos);

  yPos += 0.5;

  // CENTERED IMAGE
  const imgFrameWidth = 4.5;
  const imgFrameHeight = 4.5;
  const imgFrameX = marginLeft + (contentWidth - imgFrameWidth) / 2;

  pdf.setDrawColor(229, 231, 235);
  pdf.setLineWidth(0.01);
  pdf.rect(imgFrameX, yPos, imgFrameWidth, imgFrameHeight);

  const factsheetImageUrl = artwork.factsheet_image_path || artwork.image_url;
  if (factsheetImageUrl) {
    try {
      const imgData = await loadImageAsDataURL(factsheetImageUrl);

      const tempImg = await new Promise<HTMLImageElement>((resolve, reject) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src = imgData;
      });

      const aspectRatio = tempImg.width / tempImg.height;
      const maxImgWidth = imgFrameWidth - 0.12;
      const maxImgHeight = imgFrameHeight - 0.12;

      let imgWidth = maxImgWidth;
      let imgHeight = imgWidth / aspectRatio;

      if (imgHeight > maxImgHeight) {
        imgHeight = maxImgHeight;
        imgWidth = imgHeight * aspectRatio;
      }

      const imgX = imgFrameX + (imgFrameWidth - imgWidth) / 2;
      const imgY = yPos + (imgFrameHeight - imgHeight) / 2;

      pdf.addImage(imgData, 'JPEG', imgX, imgY, imgWidth, imgHeight);
    } catch (error) {
      console.error('Error loading image:', error);
      pdf.setFontSize(9);
      pdf.setTextColor(156, 163, 175);
      pdf.text('Image not available', imgFrameX + imgFrameWidth / 2, yPos + imgFrameHeight / 2, {
        align: 'center'
      });
      pdf.setTextColor(0, 0, 0);
    }
  } else {
    pdf.setFontSize(9);
    pdf.setTextColor(156, 163, 175);
    pdf.text('Image not provided', imgFrameX + imgFrameWidth / 2, yPos + imgFrameHeight / 2, {
      align: 'center'
    });
    pdf.setTextColor(0, 0, 0);
  }

  yPos += imgFrameHeight + 0.4;

  // ARTWORK DETAILS (Full Width)
  const addDetailRow = (label: string, value: string) => {
    if (!value || value.trim() === '') return;

    pdf.setFontSize(9);
    pdf.setFont('helvetica', 'normal');
    pdf.setTextColor(107, 114, 128);
    pdf.text(label.toUpperCase(), marginLeft, yPos);

    yPos += 0.15;
    pdf.setFontSize(11);
    pdf.setFont('helvetica', 'normal');
    pdf.setTextColor(17, 24, 39);

    const valueLines = pdf.splitTextToSize(value, contentWidth);
    valueLines.forEach((line: string) => {
      pdf.text(line, marginLeft, yPos);
      yPos += 0.15;
    });

    yPos += 0.1;
  };

  addDetailRow('Artist', artwork.artist);
  const titleDate = [artwork.title, artwork.year].filter(Boolean).join(', ');
  addDetailRow('Title, Date', titleDate);
  addDetailRow('Medium', artwork.materials);
  addDetailRow('Dimensions', artwork.dimensions_text || artwork.dimensions);
  if (borrower) {
    addDetailRow('Collection', borrower.name);
  }

  yPos += 0.2;

  // Horizontal rule
  pdf.setDrawColor(229, 231, 235);
  pdf.setLineWidth(0.01);
  pdf.line(marginLeft, yPos, pageWidth - marginRight, yPos);
  yPos += 0.3;

  // FULL-WIDTH SECTIONS
  const addSection = (title: string, entries: { entry_text: string }[]) => {
    if (!entries || entries.length === 0) return;

    // Check if we need a new page
    if (yPos > pageHeight - marginBottom - 1) {
      pdf.addPage();
      yPos = marginTop;
    }

    pdf.setFontSize(10.5);
    pdf.setFont('helvetica', 'bold');
    pdf.setTextColor(17, 24, 39);
    pdf.text(title.toUpperCase(), marginLeft, yPos);

    yPos += 0.05;
    pdf.setDrawColor(229, 231, 235);
    pdf.setLineWidth(0.01);
    pdf.line(marginLeft, yPos, pageWidth - marginRight, yPos);
    yPos += 0.25;

    pdf.setFontSize(11);
    pdf.setFont('helvetica', 'normal');
    pdf.setTextColor(17, 24, 39);

    entries.forEach(({ entry_text }) => {
      // Check page break
      if (yPos > pageHeight - marginBottom - 0.5) {
        pdf.addPage();
        yPos = marginTop;
      }

      // Bullet point
      pdf.setFillColor(17, 24, 39);
      pdf.circle(marginLeft + 0.08, yPos - 0.05, 0.02, 'F');

      // Entry text
      const entryLines = pdf.splitTextToSize(entry_text, contentWidth - 0.25);
      entryLines.forEach((line: string, idx: number) => {
        pdf.text(line, marginLeft + 0.2, yPos + (idx * 0.16));
      });

      yPos += (entryLines.length * 0.16) + 0.1;
    });

    yPos += 0.2;
  };

  addSection('Provenance', provenance);
  addSection('Exhibited', exhibitions);
  addSection('Literature', literature);

  // Notes/Condition
  if (artwork.factsheet_notes && artwork.factsheet_notes.trim()) {
    addSection('Notes / Condition', [{ entry_text: artwork.factsheet_notes }]);
  }

  // FOOTER
  const footerY = pageHeight - marginBottom - 0.2;
  pdf.setDrawColor(229, 231, 235);
  pdf.setLineWidth(0.01);
  pdf.line(marginLeft, footerY, pageWidth - marginRight, footerY);

  pdf.setFontSize(8);
  pdf.setFont('helvetica', 'italic');
  pdf.setTextColor(107, 114, 128);
  pdf.text('Curated Capital Group — Confidential Fact Sheet', marginLeft, footerY + 0.15);
  pdf.text('1 / 1', pageWidth - marginRight, footerY + 0.15, { align: 'right' });

  return pdf;
}
