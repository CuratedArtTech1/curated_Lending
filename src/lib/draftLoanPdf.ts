import jsPDF from 'jspdf';
import type { Loan, Borrower, Artwork, Settings } from '../types';
import { fromUSD, usdStr, pctLabel } from './money';
import { generateArtworkFactSheet } from './artworkFactSheet';

interface DraftLoanData {
  loan: Loan;
  borrower: Borrower;
  artworks: Artwork[];
  totalAppraisedValue: number;
  settings?: Settings | null;
}

const addHeader = (doc: jsPDF, title: string) => {
  doc.setFontSize(20);
  doc.setFont('helvetica', 'bold');
  doc.text(title, 105, 20, { align: 'center' });

  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text(`Generated: ${new Date().toLocaleDateString()}`, 105, 28, { align: 'center' });

  doc.setDrawColor(200, 200, 200);
  doc.line(20, 32, 190, 32);
};

const addFooter = (doc: jsPDF, pageNum: number) => {
  doc.setFontSize(8);
  doc.setTextColor(128, 128, 128);
  doc.text(`Page ${pageNum}`, 105, 285, { align: 'center' });
  doc.text('DRAFT - For Review Only', 105, 290, { align: 'center' });
};

export const generateArtworkValuationPDF = (data: DraftLoanData) => {
  const doc = new jsPDF();
  const { borrower, artworks, totalAppraisedValue } = data;

  addHeader(doc, 'Artwork Valuation Summary');

  let y = 45;
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text('Borrower Information', 20, y);

  y += 8;
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text(`Name: ${borrower.name}`, 20, y);
  if (borrower.contact) {
    y += 6;
    doc.text(`Contact: ${borrower.contact}`, 20, y);
  }

  y += 15;
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text('Artwork Collateral', 20, y);

  y += 10;
  artworks.forEach((artwork, index) => {
    if (y > 250) {
      addFooter(doc, 1);
      doc.addPage();
      addHeader(doc, 'Artwork Valuation Summary');
      y = 45;
    }

    doc.setFontSize(10);
    doc.setFont('helvetica', 'bold');
    doc.text(`${index + 1}. ${artwork.title}`, 20, y);

    y += 6;
    doc.setFont('helvetica', 'normal');
    doc.text(`Artist: ${artwork.artist}`, 25, y);

    if (artwork.dimensions) {
      y += 6;
      doc.text(`Dimensions: ${artwork.dimensions}`, 25, y);
    }

    if (artwork.materials) {
      y += 6;
      doc.text(`Materials: ${artwork.materials}`, 25, y);
    }

    y += 6;
    doc.setFont('helvetica', 'bold');
    doc.text(`Appraised Value: ${Number(artwork.appraised_value).toLocaleString('en-US', { style: 'currency', currency: 'USD' })}`, 25, y);
    doc.setFont('helvetica', 'normal');

    if (artwork.appraisal_date) {
      y += 6;
      doc.text(`Appraisal Date: ${new Date(artwork.appraisal_date).toLocaleDateString()}`, 25, y);
    }

    if (artwork.location) {
      y += 6;
      doc.text(`Location: ${artwork.location}`, 25, y);
    }

    y += 10;
  });

  y += 5;
  doc.setDrawColor(0, 0, 0);
  doc.line(20, y, 190, y);

  y += 8;
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text(`Total Appraised Value: ${Number(totalAppraisedValue).toLocaleString('en-US', { style: 'currency', currency: 'USD' })}`, 20, y);

  addFooter(doc, 1);

  return doc;
};

export const generateLoanTermsPDF = (data: DraftLoanData) => {
  const doc = new jsPDF();
  const { loan, borrower, totalAppraisedValue } = data;

  addHeader(doc, 'Loan Terms Statement');

  let y = 45;
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text('Borrower Information', 20, y);

  y += 8;
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text(`Name: ${borrower.name}`, 20, y);
  if (borrower.contact) {
    y += 6;
    doc.text(`Contact: ${borrower.contact}`, 20, y);
  }

  y += 15;
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text('Loan Details', 20, y);

  y += 8;
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');

  if (loan.loan_name) {
    doc.text(`Loan Name: ${loan.loan_name}`, 20, y);
    y += 6;
  }

  doc.text(`Loan ID: ${loan.id}`, 20, y);
  y += 6;
  doc.text(`Status: ${loan.status}`, 20, y);

  y += 12;
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text('Financial Terms', 20, y);

  y += 8;
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');

  const actualLtvPct = loan.ltv_override_pct !== null && loan.ltv_override_pct !== undefined ? loan.ltv_override_pct : loan.ltv_pct;
  doc.text(`Total Collateral Value: ${Number(totalAppraisedValue).toLocaleString('en-US', { style: 'currency', currency: 'USD' })}`, 20, y);
  y += 6;
  doc.text(`Loan-to-Value (LTV): ${actualLtvPct.toFixed(2)}%`, 20, y);
  y += 6;
  doc.text(`Principal Amount: ${usdStr(loan.principal_cents)}`, 20, y);
  y += 6;
  doc.text(`Interest Rate: ${(loan.interest_rate_bps / 100).toFixed(2)}% APR (${loan.interest_rate_bps} basis points)`, 20, y);
  y += 6;

  const originationFeeCents = Math.round(loan.principal_cents * (loan.origination_fee_bps / 10000));
  doc.text(`Origination Fee: ${(loan.origination_fee_bps / 100).toFixed(2)}% (${loan.origination_fee_bps} basis points) = ${usdStr(originationFeeCents)}`, 20, y);

  y += 10;
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.text('Prepaid Items', 20, y);

  y += 7;
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');

  if (loan.prepaid_interest_months && loan.prepaid_interest_months > 0) {
    const prepaidInterestCents = Math.round(loan.principal_cents * (loan.interest_rate_bps / 10000 / 12) * loan.prepaid_interest_months);
    doc.text(`Prepaid Interest: ${loan.prepaid_interest_months} months = ${usdStr(prepaidInterestCents)}`, 20, y);
    y += 6;
    const rateDisplay = (loan.interest_rate_bps / 100).toFixed(2);
    doc.text(`  (${usdStr(loan.principal_cents)} × ${rateDisplay}% ÷ 12 × ${loan.prepaid_interest_months})`, 20, y);
  } else {
    doc.text('Prepaid Interest: None', 20, y);
  }

  y += 6;
  if (loan.prepaid_fees_cents && loan.prepaid_fees_cents > 0) {
    doc.text(`Prepaid Fees: ${usdStr(loan.prepaid_fees_cents)}`, 20, y);
  } else {
    doc.text('Prepaid Fees: None', 20, y);
  }

  y += 12;
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text('Payment Schedule', 20, y);

  y += 8;
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');

  doc.text('Interest Frequency:', 20, y);
  y += 6;
  const frequency = loan.interest_frequency === 'monthly' ? 'Monthly' : 'Quarterly';
  doc.text(frequency, 20, y);

  y += 12;
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text('Important Dates', 20, y);

  y += 8;
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text(`Created: ${new Date(loan.created_at).toLocaleDateString()}`, 20, y);

  addFooter(doc, 1);

  return doc;
};

export const generateFundingStatementPDF = (data: DraftLoanData) => {
  const doc = new jsPDF();
  const { loan, borrower, settings } = data;

  addHeader(doc, 'Funding Statement');

  let y = 45;
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text('Borrower Information', 20, y);

  y += 8;
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text(`Name: ${borrower.name}`, 20, y);
  if (borrower.contact) {
    y += 6;
    doc.text(`Contact: ${borrower.contact}`, 20, y);
  }

  y += 15;
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text('Funding Breakdown', 20, y);

  y += 10;
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');

  const actualLtvPct = loan.ltv_override_pct !== null && loan.ltv_override_pct !== undefined ? loan.ltv_override_pct : loan.ltv_pct;
  const principalCents = loan.principal_cents;
  const originationFeeCents = Math.round(principalCents * (loan.origination_fee_bps / 10000));
  const prepaidInterestCents = loan.prepaid_interest_months
    ? Math.round(principalCents * (loan.interest_rate_bps / 10000 / 12) * loan.prepaid_interest_months)
    : 0;
  const prepaidFeesCents = loan.prepaid_fees_cents || 0;

  doc.text(`Principal (${actualLtvPct.toFixed(2)}% LTV):`, 20, y);
  doc.text(usdStr(principalCents), 120, y);

  y += 10;
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.text('Less: Deductions at Closing', 20, y);

  y += 8;
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');

  if (prepaidInterestCents > 0) {
    doc.text(`Prepaid Interest (${loan.prepaid_interest_months} month${loan.prepaid_interest_months > 1 ? 's' : ''} @ ${(loan.interest_rate_bps / 100).toFixed(2)}%):`, 20, y);
    doc.text(usdStr(prepaidInterestCents), 120, y);
    y += 6;
  }

  if (prepaidFeesCents > 0) {
    doc.text('Prepaid Fees:', 20, y);
    doc.text(usdStr(prepaidFeesCents), 120, y);
    y += 6;
  }

  doc.text(`Origination Fee (${(loan.origination_fee_bps / 100).toFixed(2)}%):`, 20, y);
  doc.text(usdStr(originationFeeCents), 120, y);

  y += 8;
  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  const totalDeductionsCents = originationFeeCents + prepaidInterestCents + prepaidFeesCents;
  doc.text('Total Deductions:', 20, y);
  doc.text(usdStr(totalDeductionsCents), 120, y);

  y += 2;
  doc.setDrawColor(0, 0, 0);
  doc.line(20, y, 190, y);

  y += 8;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);

  const netFundingCents = principalCents - totalDeductionsCents;
  doc.text('Net Funding to Borrower:', 20, y);
  doc.text(usdStr(netFundingCents), 120, y);

  y += 15;
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text('Net funding represents the actual cash disbursed to the', 20, y);
  y += 6;
  doc.text('borrower after deducting all closing fees and prepaid items.', 20, y);

  y += 15;
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text('Repayment Summary', 20, y);

  y += 8;
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');

  doc.text('Principal to Repay:', 20, y);
  doc.text(usdStr(principalCents), 120, y);

  y += 6;
  doc.text('Interest Rate:', 20, y);

  // Show interest rate breakdown for floating rates
  if (loan.rate_type === 'floating') {
    const primeRate = (loan.prime_rate_bps || 0) / 100;
    const spread = (loan.spread_bps || 0) / 100;
    const totalRate = (loan.interest_rate_bps / 100).toFixed(2);
    doc.text(`Prime (${primeRate.toFixed(2)}%) + Spread ${spread.toFixed(2)}% = ${totalRate}% APR`, 120, y);
  } else {
    doc.text(`${(loan.interest_rate_bps / 100).toFixed(2)}% APR`, 120, y);
  }

  y += 6;
  doc.text('Interest Frequency:', 20, y);
  const freq = loan.interest_frequency === 'monthly' ? 'Monthly' : 'Quarterly';
  doc.text(freq, 120, y);

  addFooter(doc, 1);

  return doc;
};

export const generateCombinedLoanPackagePDF = (data: DraftLoanData) => {
  const { loan, borrower, artworks, totalAppraisedValue } = data;
  const doc = new jsPDF();

  addHeader(doc, 'Loan Package - Complete Overview');

  let y = 45;
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text('Table of Contents', 20, y);

  y += 10;
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text('1. Loan Terms Statement', 25, y);
  y += 6;
  doc.text('2. Funding Statement', 25, y);
  y += 6;
  doc.text('3. Artwork Valuation Summary', 25, y);

  addFooter(doc, 1);

  // Page 2: Loan Terms
  doc.addPage();
  addHeader(doc, 'Loan Terms Statement');

  y = 45;
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text('Borrower Information', 20, y);

  y += 8;
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text(`Name: ${borrower.name}`, 20, y);
  if (borrower.contact) {
    y += 6;
    doc.text(`Contact: ${borrower.contact}`, 20, y);
  }

  y += 15;
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text('Loan Details', 20, y);

  y += 8;
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');

  if (loan.loan_name) {
    doc.text(`Loan Name: ${loan.loan_name}`, 20, y);
    y += 6;
  }

  doc.text(`Loan ID: ${loan.id}`, 20, y);
  y += 6;
  doc.text(`Status: ${loan.status}`, 20, y);

  y += 12;
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text('Financial Terms', 20, y);

  y += 8;
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');

  const actualLtvPct = loan.ltv_override_pct !== null && loan.ltv_override_pct !== undefined ? loan.ltv_override_pct : loan.ltv_pct;
  doc.text(`Total Collateral Value: ${Number(totalAppraisedValue).toLocaleString('en-US', { style: 'currency', currency: 'USD' })}`, 20, y);
  y += 6;
  doc.text(`Loan-to-Value (LTV): ${actualLtvPct.toFixed(2)}%`, 20, y);
  y += 6;
  doc.text(`Principal Amount: ${usdStr(loan.principal_cents)}`, 20, y);
  y += 6;
  doc.text(`Interest Rate: ${(loan.interest_rate_bps / 100).toFixed(2)}% APR (${loan.interest_rate_bps} basis points)`, 20, y);
  y += 6;

  const originationFeeCents = Math.round(loan.principal_cents * (loan.origination_fee_bps / 10000));
  doc.text(`Origination Fee: ${(loan.origination_fee_bps / 100).toFixed(2)}% = ${usdStr(originationFeeCents)}`, 20, y);

  addFooter(doc, 2);

  // Page 3: Funding Statement
  doc.addPage();
  addHeader(doc, 'Funding Statement');

  y = 45;
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text('Borrower Information', 20, y);

  y += 8;
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text(`Name: ${borrower.name}`, 20, y);
  if (borrower.contact) {
    y += 6;
    doc.text(`Contact: ${borrower.contact}`, 20, y);
  }

  y += 15;
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text('Funding Breakdown', 20, y);

  y += 10;
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');

  const principalCents = loan.principal_cents;
  const prepaidInterestCents = loan.prepaid_interest_months
    ? Math.round(principalCents * (loan.interest_rate_bps / 10000 / 12) * loan.prepaid_interest_months)
    : 0;
  const prepaidFeesCents = loan.prepaid_fees_cents || 0;

  doc.text(`Principal (${actualLtvPct.toFixed(2)}% LTV):`, 20, y);
  doc.text(usdStr(principalCents), 120, y);

  y += 10;
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.text('Less: Deductions at Closing', 20, y);

  y += 8;
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');

  if (prepaidInterestCents > 0) {
    doc.text(`Prepaid Interest (${loan.prepaid_interest_months} month${loan.prepaid_interest_months > 1 ? 's' : ''} @ ${(loan.interest_rate_bps / 100).toFixed(2)}%):`, 20, y);
    doc.text(usdStr(prepaidInterestCents), 120, y);
    y += 6;
  }

  if (prepaidFeesCents > 0) {
    doc.text('Prepaid Fees:', 20, y);
    doc.text(usdStr(prepaidFeesCents), 120, y);
    y += 6;
  }

  doc.text(`Origination Fee (${(loan.origination_fee_bps / 100).toFixed(2)}%):`, 20, y);
  doc.text(usdStr(originationFeeCents), 120, y);

  y += 8;
  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  const totalDeductionsCents = originationFeeCents + prepaidInterestCents + prepaidFeesCents;
  doc.text('Total Deductions:', 20, y);
  doc.text(usdStr(totalDeductionsCents), 120, y);

  y += 2;
  doc.setDrawColor(0, 0, 0);
  doc.line(20, y, 190, y);

  y += 8;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);

  const netFundingCents = principalCents - totalDeductionsCents;
  doc.text('Net Funding to Borrower:', 20, y);
  doc.text(usdStr(netFundingCents), 120, y);

  addFooter(doc, 3);

  // Page 4+: Artwork Valuation
  doc.addPage();
  addHeader(doc, 'Artwork Valuation Summary');

  y = 45;
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text('Borrower Information', 20, y);

  y += 8;
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text(`Name: ${borrower.name}`, 20, y);
  if (borrower.contact) {
    y += 6;
    doc.text(`Contact: ${borrower.contact}`, 20, y);
  }

  y += 15;
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text('Collateral Artworks', 20, y);

  y += 10;
  artworks.forEach((artwork, index) => {
    if (y > 250) {
      doc.addPage();
      y = 40;
    }

    doc.setFontSize(11);
    doc.setFont('helvetica', 'bold');
    doc.text(`${index + 1}. ${artwork.artist} - ${artwork.title}`, 20, y);

    y += 6;
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.text(`Appraised Value: ${Number(artwork.appraised_value).toLocaleString('en-US', { style: 'currency', currency: 'USD' })}`, 25, y);

    if (artwork.year) {
      y += 6;
      doc.text(`Year: ${artwork.year}`, 25, y);
    }

    if (artwork.medium) {
      y += 6;
      doc.text(`Medium: ${artwork.medium}`, 25, y);
    }

    y += 10;
  });

  y += 5;
  doc.setDrawColor(0, 0, 0);
  doc.line(20, y, 190, y);

  y += 8;
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text(`Total Appraised Value: ${Number(totalAppraisedValue).toLocaleString('en-US', { style: 'currency', currency: 'USD' })}`, 20, y);

  const currentPage = doc.internal.pages.length - 1;
  addFooter(doc, currentPage);

  return doc;
};

export const generateLenderIncomeStatementPDF = (data: DraftLoanData) => {
  const doc = new jsPDF();
  const { loan, borrower, totalAppraisedValue, settings } = data;
  const PAGE_MARGIN_BOTTOM = 270;
  let currentPage = 1;

  const checkPageBreak = (neededSpace: number): number => {
    if (y + neededSpace > PAGE_MARGIN_BOTTOM) {
      doc.addPage();
      currentPage++;
      addHeader(doc, 'Lender Income Statement - Internal Use Only');
      addFooter(doc, currentPage);
      return 45;
    }
    return y;
  };

  addHeader(doc, 'Lender Income Statement - Internal Use Only');

  let y = 45;
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text('Loan Overview', 20, y);

  y += 8;
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text(`Borrower: ${borrower.name}`, 20, y);

  y += 6;
  if (loan.loan_name) {
    doc.text(`Loan Name: ${loan.loan_name}`, 20, y);
    y += 6;
  }
  doc.text(`Loan ID: ${loan.id}`, 20, y);

  y += 15;
  y = checkPageBreak(50);

  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text('Loan Terms', 20, y);

  y += 8;
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');

  const actualLtvPct = loan.ltv_override_pct !== null && loan.ltv_override_pct !== undefined ? loan.ltv_override_pct : loan.ltv_pct;
  const principalCents = loan.principal_cents;
  const originationFeeCents = Math.round(principalCents * (loan.origination_fee_bps / 10000));
  const prepaidInterestCents = loan.prepaid_interest_months
    ? Math.round(principalCents * (loan.interest_rate_bps / 10000 / 12) * loan.prepaid_interest_months)
    : 0;
  const prepaidFeesCents = loan.prepaid_fees_cents || 0;

  doc.text(`Total Collateral Value: ${Number(totalAppraisedValue).toLocaleString('en-US', { style: 'currency', currency: 'USD' })}`, 20, y);
  y += 6;
  doc.text(`Loan-to-Value (LTV): ${actualLtvPct.toFixed(2)}%`, 20, y);
  y += 6;
  doc.text(`Principal Amount: ${usdStr(principalCents)}`, 20, y);
  y += 6;
  doc.text(`Interest Rate: ${(loan.interest_rate_bps / 100).toFixed(2)}% APR`, 20, y);
  y += 6;
  doc.text(`Interest Frequency: ${loan.interest_frequency === 'monthly' ? 'Monthly' : 'Quarterly'}`, 20, y);

  y += 15;
  y = checkPageBreak(60);

  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text('Projected Income Summary', 20, y);

  y += 10;
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');

  doc.text('One-Time Income (At Closing):', 20, y);
  y += 8;
  doc.text(`  Origination Fee (${(loan.origination_fee_bps / 100).toFixed(2)}%):`, 20, y);
  doc.text(usdStr(originationFeeCents), 120, y);

  if (prepaidInterestCents > 0) {
    y += 6;
    doc.text(`  Prepaid Interest (${loan.prepaid_interest_months} month${loan.prepaid_interest_months > 1 ? 's' : ''}):`, 20, y);
    doc.text(usdStr(prepaidInterestCents), 120, y);
  }

  y += 2;
  doc.setDrawColor(200, 200, 200);
  doc.line(20, y, 190, y);

  y += 8;
  doc.setFont('helvetica', 'bold');
  const totalClosingIncomeCents = originationFeeCents + prepaidInterestCents;
  doc.text('Total Closing Income:', 20, y);
  doc.text(usdStr(totalClosingIncomeCents), 120, y);

  if (prepaidFeesCents > 0) {
    y += 12;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(100, 100, 100);
    doc.text('Note: Prepaid fees are allocated to cover expenses and not included as lender income.', 20, y);
    y += 5;
    doc.text(`Prepaid Fees Collected (Not Income): ${usdStr(prepaidFeesCents)}`, 20, y);
    doc.setTextColor(0, 0, 0);
    doc.setFontSize(10);
  }

  y += 15;
  y = checkPageBreak(30);

  doc.setFont('helvetica', 'normal');
  doc.text('Recurring Income:', 20, y);

  y += 8;
  const frequency = loan.interest_frequency === 'monthly' ? 'Monthly' : 'Quarterly';
  const periodsPerYear = loan.interest_frequency === 'monthly' ? 12 : 4;
  const interestPerPeriodCents = Math.round(principalCents * (loan.interest_rate_bps / 10000) / periodsPerYear);

  doc.text(`  ${frequency} Interest Payment:`, 20, y);
  doc.text(usdStr(interestPerPeriodCents), 120, y);

  y += 6;
  const annualInterestCents = Math.round(principalCents * (loan.interest_rate_bps / 10000));
  doc.text('  Annual Interest (estimated):',20, y);
  doc.text(usdStr(annualInterestCents), 120, y);

  y += 15;
  y = checkPageBreak(80);

  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text('Servicer Fees', 20, y);

  y += 8;
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');

  const servicerFeeBps = settings?.servicer_fee_bps || 100;
  const servicerFeePerPeriodCents = Math.round(interestPerPeriodCents * (servicerFeeBps / 10000));
  const annualServicerFeeCents = Math.round(annualInterestCents * (servicerFeeBps / 10000));

  doc.text(`  ${frequency} Servicer Fee (${(servicerFeeBps / 100).toFixed(2)}% of interest):`, 20, y);
  doc.text(usdStr(servicerFeePerPeriodCents), 120, y);

  y += 6;
  doc.text('  Annual Servicer Fee (estimated):',20, y);
  doc.text(usdStr(annualServicerFeeCents), 120, y);

  y += 15;
  y = checkPageBreak(70);

  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text('Net Income to Lender', 20, y);

  y += 10;
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');

  doc.text('Year 1 Projected Income:', 20, y);
  y += 6;
  const adjustedYear1InterestCents = annualInterestCents - prepaidInterestCents;
  const year1ServicerFeeCents = Math.round(adjustedYear1InterestCents * (servicerFeeBps / 10000));
  const year1NetIncomeCents = totalClosingIncomeCents + adjustedYear1InterestCents - year1ServicerFeeCents;

  doc.text(`  Closing Income: ${usdStr(totalClosingIncomeCents)}`, 25, y);
  y += 6;
  doc.text(`  Interest Income (remaining ${12 - (loan.prepaid_interest_months || 0)} months): ${usdStr(adjustedYear1InterestCents)}`, 25, y);
  y += 6;
  doc.text(`  Less: Servicer Fee: (${usdStr(year1ServicerFeeCents)})`, 25, y);
  y += 2;
  doc.setDrawColor(200, 200, 200);
  doc.line(25, y, 190, y);
  y += 6;
  doc.setFont('helvetica', 'bold');
  doc.text(`  Year 1 Net Income: ${usdStr(year1NetIncomeCents)}`, 25, y);

  y += 12;
  doc.setFont('helvetica', 'normal');
  doc.text('Subsequent Years (Annual):', 20, y);
  y += 6;
  doc.text(`  Interest Income: ${usdStr(annualInterestCents)}`, 25, y);
  y += 6;
  doc.text(`  Less: Servicer Fee: (${usdStr(annualServicerFeeCents)})`, 25, y);
  y += 2;
  doc.line(25, y, 190, y);
  y += 6;
  doc.setFont('helvetica', 'bold');
  const annualNetIncomeCents = annualInterestCents - annualServicerFeeCents;
  doc.text(`  Annual Net Income: ${usdStr(annualNetIncomeCents)}`, 25, y);

  y += 15;
  y = checkPageBreak(50);

  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text('Capital Deployment', 20, y);

  y += 8;
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');

  const netFundingCents = principalCents - totalClosingIncomeCents;
  doc.text('Net Capital Required:', 20, y);
  doc.text(usdStr(netFundingCents), 120, y);

  y += 6;
  const principalStr = usdStr(principalCents);
  const closingIncomeStr = usdStr(totalClosingIncomeCents);
  doc.text(`(Principal ${principalStr} - Closing Income ${closingIncomeStr})`, 20, y);

  y += 10;
  const effectiveYield1Pct = netFundingCents > 0 ? (year1NetIncomeCents / netFundingCents) * 100 : 0;
  doc.text(`Year 1 Net Return on Capital: ${effectiveYield1Pct.toFixed(2)}%`, 20, y);

  y += 6;
  const ongoingYieldPct = netFundingCents > 0 ? (annualNetIncomeCents / netFundingCents) * 100 : 0;
  doc.text(`Ongoing Net Annual Return: ${ongoingYieldPct.toFixed(2)}%`, 20, y);

  y += 10;
  doc.setFontSize(9);
  doc.setTextColor(100, 100, 100);
  doc.text('Note: Returns calculated net of servicer fees', 20, y);

  addFooter(doc, currentPage);

  return doc;
};

interface ProceedsData {
  borrower: Borrower;
  projectedFunding: number;
  originationFee: number;
  prepaidInterest: number;
  prepaidFees: number;
  prepaidFeesNote?: string;
  netProceeds: number;
  principal: number;
  interestRate: number;
  ltvPct: number;
  totalAppraisedValue: number;
  rateType?: 'fixed' | 'floating';
  primeRate?: number;
  spread?: number;
}

export const generateProceedsSchedulePDF = (data: ProceedsData) => {
  const doc = new jsPDF();
  const {
    borrower,
    projectedFunding,
    originationFee,
    prepaidInterest,
    prepaidFees,
    prepaidFeesNote,
    netProceeds,
    principal,
    interestRate,
    ltvPct,
    totalAppraisedValue,
    rateType,
    primeRate,
    spread
  } = data;

  addHeader(doc, 'Proceeds Schedule');

  let y = 45;
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text('Borrower Information', 20, y);

  y += 8;
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text(`Name: ${borrower.name}`, 20, y);
  if (borrower.contact) {
    y += 6;
    doc.text(`Contact: ${borrower.contact}`, 20, y);
  }

  y += 15;
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text('Loan Summary', 20, y);

  y += 8;
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');

  doc.text(`Total Collateral Value: ${usdStr(totalAppraisedValue)}`, 20, y);
  y += 6;
  doc.text(`Loan-to-Value Ratio: ${ltvPct.toFixed(2)}%`, 20, y);
  y += 6;

  // Interest rate with breakdown
  if (rateType === 'floating' && primeRate !== undefined && spread !== undefined) {
    const totalRate = (interestRate / 100).toFixed(2);
    doc.text(`Interest Rate: Prime (${primeRate.toFixed(2)}%) + Spread ${spread.toFixed(2)}% = ${totalRate}% APR`, 20, y);
  } else {
    doc.text(`Interest Rate: ${(interestRate / 100).toFixed(2)}% APR`, 20, y);
  }

  y += 15;
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text('Proceeds Breakdown', 20, y);

  y += 10;
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');

  doc.text('Loan Principal:', 20, y);
  doc.text(usdStr(principal), 120, y);

  y += 10;
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.text('Less: Deductions at Closing', 20, y);

  y += 8;
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');

  if (originationFee > 0) {
    doc.text('Origination Fee:', 20, y);
    doc.text(usdStr(originationFee), 120, y);
    y += 6;
  }

  if (prepaidInterest > 0) {
    doc.text('Prepaid Interest:', 20, y);
    doc.text(usdStr(prepaidInterest), 120, y);
    y += 6;
  }

  if (prepaidFees > 0) {
    const feesLabel = prepaidFeesNote ? `Prepaid Fees (${prepaidFeesNote}):` : 'Prepaid Fees:';
    doc.text(feesLabel, 20, y);
    doc.text(usdStr(prepaidFees), 120, y);
    y += 6;
  }

  y += 2;
  doc.setDrawColor(0, 0, 0);
  doc.line(20, y, 190, y);

  y += 8;
  doc.setFont('helvetica', 'bold');
  const totalDeductions = originationFee + prepaidInterest + prepaidFees;
  doc.text('Total Deductions:', 20, y);
  doc.text(usdStr(totalDeductions), 120, y);

  y += 2;
  doc.line(20, y, 190, y);

  y += 10;
  doc.setFontSize(12);
  doc.text('Net Proceeds to Borrower:', 20, y);
  doc.text(usdStr(netProceeds), 120, y);

  y += 15;
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 100, 100);
  doc.text('Net proceeds represent the actual funds that will be disbursed to the borrower', 20, y);
  y += 5;
  doc.text('after deducting all fees and prepaid amounts at loan closing.', 20, y);

  addFooter(doc, 1);

  return doc;
};


export const generateCompleteLoanPackageWithFactSheets = async (data: DraftLoanData): Promise<Blob[]> => {
  // Generate all PDFs separately since jsPDF doesn't support merging
  const pdfs: Blob[] = [];

  // 1. Main loan package
  const mainPackage = generateCombinedLoanPackagePDF(data);
  pdfs.push(mainPackage.output('blob'));

  // 2. Individual fact sheets for each artwork
  for (const artwork of data.artworks) {
    try {
      const factSheet = await generateArtworkFactSheet({
        artwork,
        borrower: data.borrower,
        includeImage: true,
      });
      pdfs.push(factSheet.output('blob'));
    } catch (error) {
      console.error(`Error generating fact sheet for ${artwork.title}:`, error);
    }
  }

  return pdfs;
};
