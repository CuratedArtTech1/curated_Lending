import React, { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { jsPDF } from 'jspdf';
import { FileText, Download } from 'lucide-react';

interface ReportsProps {
  onBack: () => void;
}

const Reports: React.FC<ReportsProps> = ({ onBack }) => {
  const [loans, setLoans] = useState<any[]>([]);
  const [borrowers, setBorrowers] = useState<any[]>([]);
  const [transactions, setTransactions] = useState<any[]>([]);
  const [facilities, setFacilities] = useState<any[]>([]);
  const [artworks, setArtworks] = useState<any[]>([]);
  const [loanArtworks, setLoanArtworks] = useState<any[]>([]);
  const [settings, setSettings] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    const [loansRes, borrowersRes, txRes, facilitiesRes, artworksRes, loanArtworksRes, settingsRes] = await Promise.all([
      supabase.from('loans').select('*').order('created_at', { ascending: false }),
      supabase.from('borrowers').select('*'),
      supabase.from('transactions').select('*').order('date', { ascending: false }),
      supabase.from('lender_facilities').select('*'),
      supabase.from('artworks').select('*'),
      supabase.from('loan_artworks').select('*'),
      supabase.from('settings').select('*').single()
    ]);

    setLoans(loansRes.data || []);
    setBorrowers(borrowersRes.data || []);
    setTransactions(txRes.data || []);
    setFacilities(facilitiesRes.data || []);
    setArtworks(artworksRes.data || []);
    setLoanArtworks(loanArtworksRes.data || []);
    setSettings(settingsRes.data);
    setLoading(false);
  };

  const currency = (n: number): string =>
    (isNaN(Number(n)) ? 0 : Number(n)).toLocaleString(undefined, {
      style: 'currency',
      currency: 'USD',
      maximumFractionDigits: 2,
    });

  const loanBalance = (loanId: string): number => {
    const advances = transactions
      .filter((t) => t.loan_id === loanId && t.type === 'advance')
      .reduce((s, t) => s + Number(t.amount), 0);
    const repayments = transactions
      .filter((t) => t.loan_id === loanId && t.type === 'repayment')
      .reduce((s, t) => s + Number(t.amount), 0);
    return Math.max(0, advances - repayments);
  };

  const interestDue = (loanId: string): number => {
    const due = transactions
      .filter((t) => t.loan_id === loanId && t.type === 'interest_due')
      .reduce((s, t) => s + Number(t.amount), 0);
    const paid = transactions
      .filter((t) => t.loan_id === loanId && t.type === 'interest_payment')
      .reduce((s, t) => s + Number(t.amount), 0);
    return Math.max(0, due - paid);
  };

  const feesDue = (loanId: string): number => {
    const due = transactions
      .filter((t) => t.loan_id === loanId && t.type === 'fee')
      .reduce((s, t) => s + Number(t.amount), 0);
    const paid = transactions
      .filter((t) => t.loan_id === loanId && t.type === 'fee_payment')
      .reduce((s, t) => s + Number(t.amount), 0);
    return Math.max(0, due - paid);
  };

  const getLoanArtworks = (loanId: string) => {
    const artworkIds = loanArtworks.filter((la) => la.loan_id === loanId).map((la) => la.artwork_id);
    return artworks.filter((a) => artworkIds.includes(a.id));
  };

  const totalCollateralValue = (loanId: string): number => {
    return getLoanArtworks(loanId).reduce((s, a) => s + Number(a.appraised_value || 0), 0);
  };

  const currentAPR = (loan: any): number => {
    const rateBps = loan.interest_rate_bps || loan.interest_rate_override_bps || 0;
    return rateBps / 100;
  };

  const ltvPct = (loan: any): number => {
    const bal = loanBalance(loan.id);
    const tv = totalCollateralValue(loan.id);
    return tv > 0 ? (bal / tv) * 100 : 0;
  };

  const generatePortfolioSummary = () => {
    const doc = new jsPDF();
    let y = 20;

    doc.setFontSize(18);
    doc.setFont('helvetica', 'bold');
    doc.text('PORTFOLIO SUMMARY REPORT', 105, y, { align: 'center' });
    y += 10;
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.text(`Report Date: ${new Date().toISOString().slice(0, 10)}`, 105, y, { align: 'center' });
    y += 15;

    const activeLoans = loans.filter(l => l.status === 'active');
    const totalPrincipal = activeLoans.reduce((sum, l) => sum + loanBalance(l.id), 0);
    const totalInterestDue = activeLoans.reduce((sum, l) => sum + interestDue(l.id), 0);
    const totalFeesDue = activeLoans.reduce((sum, l) => sum + feesDue(l.id), 0);
    const totalCollateral = activeLoans.reduce((sum, l) => sum + totalCollateralValue(l.id), 0);
    const portfolioLTV = totalCollateral > 0 ? (totalPrincipal / totalCollateral) * 100 : 0;

    const add = (label: string, value: string, bold = false) => {
      doc.setFont('helvetica', bold ? 'bold' : 'normal');
      doc.text(label, 14, y);
      doc.text(value, 200, y, { align: 'right' });
      y += 6;
    };

    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.text('PORTFOLIO OVERVIEW', 14, y);
    y += 8;

    doc.setFontSize(10);
    add('Total Active Loans:', activeLoans.length.toString());
    add('Total Borrowers:', borrowers.length.toString());
    add('Total Facilities:', facilities.length.toString());
    y += 4;

    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.text('FINANCIAL SUMMARY', 14, y);
    y += 8;

    doc.setFontSize(10);
    add('Total Principal Outstanding:', currency(totalPrincipal));
    add('Total Interest Due:', currency(totalInterestDue));
    add('Total Fees Due:', currency(totalFeesDue));
    y += 2;
    doc.line(14, y, 200, y);
    y += 5;
    add('Total Amount Due:', currency(totalPrincipal + totalInterestDue + totalFeesDue), true);
    y += 8;

    add('Total Collateral Value:', currency(totalCollateral));
    add('Portfolio LTV:', `${portfolioLTV.toFixed(2)}%`);
    add('LTV Limit:', `${settings?.ltv_limit || 45}%`);
    y += 10;

    const servicerFeeBps = settings?.servicer_fee_bps || 100;
    const estimatedServicerFee = totalInterestDue * (servicerFeeBps / 10000);
    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.text('SERVICER FEES', 14, y);
    y += 8;
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    add('Servicer Fee Rate:', `${(servicerFeeBps / 100).toFixed(2)}% of interest`);
    add('Estimated Servicer Fee on Due Interest:', currency(estimatedServicerFee));
    y += 10;

    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.text('FACILITY BREAKDOWN', 14, y);
    y += 8;

    doc.setFontSize(10);
    facilities.forEach((facility) => {
      if (y > 270) {
        doc.addPage();
        y = 20;
      }

      const facilityLoans = activeLoans.filter(l => l.facility_id === facility.id);
      const facilityPrincipal = facilityLoans.reduce((sum, l) => sum + loanBalance(l.id), 0);
      const facilityLimit = Number(facility.facility_limit || 0);
      const utilization = facilityLimit > 0 ? (facilityPrincipal / facilityLimit) * 100 : 0;

      doc.setFont('helvetica', 'bold');
      doc.text(`${facility.name} (${facility.lender_name})`, 14, y);
      y += 6;
      doc.setFont('helvetica', 'normal');
      add('  Active Loans:', facilityLoans.length.toString());
      add('  Deployed:', currency(facilityPrincipal));
      add('  Facility Limit:', currency(facilityLimit));
      add('  Utilization:', `${utilization.toFixed(1)}%`);
      y += 4;
    });

    if (y > 240) {
      doc.addPage();
      y = 20;
    }

    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.text('LOAN DETAILS', 14, y);
    y += 8;

    doc.setFontSize(8);
    doc.setFont('helvetica', 'bold');
    doc.text('Borrower', 14, y);
    doc.text('Loan', 60, y);
    doc.text('Balance', 110, y, { align: 'right' });
    doc.text('Int+Fees', 145, y, { align: 'right' });
    doc.text('APR', 165, y, { align: 'right' });
    doc.text('LTV', 185, y, { align: 'right' });
    y += 4;
    doc.line(14, y, 200, y);
    y += 4;

    doc.setFont('helvetica', 'normal');
    activeLoans.forEach((loan) => {
      if (y > 280) {
        doc.addPage();
        y = 20;
      }

      const borrower = borrowers.find(b => b.id === loan.borrower_id);
      const balance = loanBalance(loan.id);
      const intFees = interestDue(loan.id) + feesDue(loan.id);
      const apr = currentAPR(loan);
      const ltv = ltvPct(loan);

      doc.text(borrower?.name?.slice(0, 20) || 'Unknown', 14, y);
      doc.text(loan.loan_name?.slice(0, 20) || loan.id.slice(0, 8), 60, y);
      doc.text(currency(balance).slice(0, 15), 110, y, { align: 'right' });
      doc.text(currency(intFees).slice(0, 12), 145, y, { align: 'right' });
      doc.text(`${apr.toFixed(2)}%`, 165, y, { align: 'right' });
      doc.text(`${ltv.toFixed(1)}%`, 185, y, { align: 'right' });
      y += 6;
    });

    doc.save(`Portfolio_Summary_${new Date().toISOString().slice(0, 10)}.pdf`);
  };

  const generateTransactionReport = () => {
    const doc = new jsPDF();
    let y = 20;

    doc.setFontSize(18);
    doc.setFont('helvetica', 'bold');
    doc.text('TRANSACTION REPORT', 105, y, { align: 'center' });
    y += 10;
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.text(`Report Date: ${new Date().toISOString().slice(0, 10)}`, 105, y, { align: 'center' });
    y += 15;

    const recentTxs = transactions.slice(0, 100);

    doc.setFontSize(8);
    doc.setFont('helvetica', 'bold');
    doc.text('Date', 14, y);
    doc.text('Borrower', 38, y);
    doc.text('Loan', 70, y);
    doc.text('Type', 100, y);
    doc.text('Amount', 170, y, { align: 'right' });
    y += 4;
    doc.line(14, y, 200, y);
    y += 4;

    doc.setFont('helvetica', 'normal');
    recentTxs.forEach((tx) => {
      if (y > 280) {
        doc.addPage();
        y = 20;
      }

      const loan = loans.find(l => l.id === tx.loan_id);
      const borrower = borrowers.find(b => b.id === loan?.borrower_id);

      const typeDisplay = tx.type === 'interest_due' ? 'Int Due' :
                         tx.type === 'interest_payment' ? 'Int Paid' :
                         tx.type === 'fee_payment' ? 'Fee Paid' :
                         tx.type.charAt(0).toUpperCase() + tx.type.slice(1);

      doc.text(tx.date, 14, y);
      doc.text(borrower?.name?.slice(0, 15) || '—', 38, y);
      doc.text(loan?.loan_name?.slice(0, 15) || loan?.id?.slice(0, 8) || '—', 70, y);
      doc.text(typeDisplay, 100, y);
      doc.text(currency(tx.amount), 170, y, { align: 'right' });
      y += 5;
    });

    doc.save(`Transaction_Report_${new Date().toISOString().slice(0, 10)}.pdf`);
  };

  const generateCCGIncomeStatement = () => {
    const doc = new jsPDF();
    let y = 20;

    doc.setFontSize(18);
    doc.setFont('helvetica', 'bold');
    doc.text('CCG SERVICER INCOME STATEMENT', 105, y, { align: 'center' });
    y += 10;
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.text(`Report Date: ${new Date().toISOString().slice(0, 10)}`, 105, y, { align: 'center' });
    y += 15;

    const activeLoansData = loans.filter(l => l.status === 'active');

    let totalCCGOrigination = 0;
    let totalCCGMinInterest = 0;
    let totalCCGExcessInterest = 0;

    activeLoansData.forEach((loan) => {
      const principalCents = loan.principal_cents || 0;
      const principal = principalCents / 100;
      const origFeeBps = loan.origination_fee_bps || 0;
      const rateBps = loan.interest_rate_bps || loan.interest_rate_override_bps || 0;
      const rate = rateBps / 100;

      const loanPrimeBps = loan.prime_rate_override_bps || loan.prime_rate_bps || (settings?.prime_rate_bps || 800);
      const loanPrimeRate = loanPrimeBps / 100;
      const minimumRate = loanPrimeRate + 4.0;

      const first1Pct = Math.min(origFeeBps / 100, 1.0);
      const above1Pct = Math.max((origFeeBps / 100) - 1.0, 0);
      const ccgOrig = (principal * first1Pct * 0.5) + (principal * above1Pct * 0.75);
      totalCCGOrigination += ccgOrig;

      const annualInterest = principal * (rate / 100);
      const minimumInterest = principal * (minimumRate / 100);
      const excessInterest = Math.max(annualInterest - minimumInterest, 0);

      totalCCGMinInterest += minimumInterest * 0.10;
      totalCCGExcessInterest += excessInterest * 0.50;
    });

    const add = (label: string, value: string, bold = false) => {
      doc.setFont('helvetica', bold ? 'bold' : 'normal');
      doc.text(label, 14, y);
      doc.text(value, 200, y, { align: 'right' });
      y += 6;
    };

    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.text('REVENUE SUMMARY', 14, y);
    y += 8;

    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    add('Active Loans:', activeLoansData.length.toString());
    y += 4;

    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.text('ORIGINATION FEE REVENUE', 14, y);
    y += 8;

    doc.setFontSize(10);
    add('CCG Share (First 1%: 50%, Above 1%: 75%):', currency(totalCCGOrigination));
    y += 8;

    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.text('INTEREST REVENUE', 14, y);
    y += 8;

    doc.setFontSize(10);
    add('Minimum Interest (Loan Prime + 4%):', '');
    add('  CCG Share (10%):', currency(totalCCGMinInterest));
    y += 2;
    add('Excess Interest (Above Minimum):', '');
    add('  CCG Share (50%):', currency(totalCCGExcessInterest));
    y += 8;

    doc.line(14, y, 200, y);
    y += 5;
    doc.setFont('helvetica', 'bold');
    const totalCCGRevenue = totalCCGOrigination + totalCCGMinInterest + totalCCGExcessInterest;
    add('TOTAL CCG REVENUE:', currency(totalCCGRevenue), true);
    y += 10;

    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.text('XRC LENDER REVENUE', 14, y);
    y += 8;

    let totalXRCOrigination = 0;
    let totalXRCMinInterest = 0;
    let totalXRCExcessInterest = 0;

    activeLoansData.forEach((loan) => {
      const principalCents = loan.principal_cents || 0;
      const principal = principalCents / 100;
      const origFeeBps = loan.origination_fee_bps || 0;
      const rateBps = loan.interest_rate_bps || loan.interest_rate_override_bps || 0;
      const rate = rateBps / 100;

      const loanPrimeBps = loan.prime_rate_override_bps || loan.prime_rate_bps || (settings?.prime_rate_bps || 800);
      const loanPrimeRate = loanPrimeBps / 100;
      const minimumRate = loanPrimeRate + 4.0;

      const first1Pct = Math.min(origFeeBps / 100, 1.0);
      const above1Pct = Math.max((origFeeBps / 100) - 1.0, 0);
      const xrcOrig = (principal * first1Pct * 0.5) + (principal * above1Pct * 0.25);
      totalXRCOrigination += xrcOrig;

      const annualInterest = principal * (rate / 100);
      const minimumInterest = principal * (minimumRate / 100);
      const excessInterest = Math.max(annualInterest - minimumInterest, 0);

      totalXRCMinInterest += minimumInterest * 0.90;
      totalXRCExcessInterest += excessInterest * 0.50;
    });

    doc.setFontSize(10);
    add('Origination Fee Share:', currency(totalXRCOrigination));
    add('Minimum Interest Share (90%):', currency(totalXRCMinInterest));
    add('Excess Interest Share (50%):', currency(totalXRCExcessInterest));
    y += 2;
    doc.line(14, y, 200, y);
    y += 5;
    const totalXRCRevenue = totalXRCOrigination + totalXRCMinInterest + totalXRCExcessInterest;
    add('TOTAL XRC REVENUE:', currency(totalXRCRevenue), true);
    y += 10;

    if (y > 240) {
      doc.addPage();
      y = 20;
    }

    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.text('REVENUE BREAKDOWN BY LOAN', 14, y);
    y += 8;

    doc.setFontSize(8);
    doc.setFont('helvetica', 'bold');
    doc.text('Borrower', 14, y);
    doc.text('Loan', 55, y);
    doc.text('CCG Orig', 90, y, { align: 'right' });
    doc.text('CCG Int', 125, y, { align: 'right' });
    doc.text('XRC Rev', 165, y, { align: 'right' });
    doc.text('Total', 200, y, { align: 'right' });
    y += 4;
    doc.line(14, y, 200, y);
    y += 4;

    doc.setFont('helvetica', 'normal');
    activeLoansData.forEach((loan) => {
      if (y > 280) {
        doc.addPage();
        y = 20;
      }

      const borrower = borrowers.find(b => b.id === loan.borrower_id);
      const principalCents = loan.principal_cents || 0;
      const principal = principalCents / 100;
      const origFeeBps = loan.origination_fee_bps || 0;
      const rateBps = loan.interest_rate_bps || loan.interest_rate_override_bps || 0;
      const rate = rateBps / 100;

      const loanPrimeBps = loan.prime_rate_override_bps || loan.prime_rate_bps || (settings?.prime_rate_bps || 800);
      const loanPrimeRate = loanPrimeBps / 100;
      const minimumRate = loanPrimeRate + 4.0;

      const first1Pct = Math.min(origFeeBps / 100, 1.0);
      const above1Pct = Math.max((origFeeBps / 100) - 1.0, 0);
      const ccgOrig = (principal * first1Pct * 0.5) + (principal * above1Pct * 0.75);
      const xrcOrig = (principal * first1Pct * 0.5) + (principal * above1Pct * 0.25);

      const annualInterest = principal * (rate / 100);
      const minimumInterest = principal * (minimumRate / 100);
      const excessInterest = Math.max(annualInterest - minimumInterest, 0);

      const ccgInt = (minimumInterest * 0.10) + (excessInterest * 0.50);
      const xrcRev = xrcOrig + (minimumInterest * 0.90) + (excessInterest * 0.50);
      const totalRev = ccgOrig + ccgInt + xrcRev;

      doc.text(borrower?.name?.slice(0, 18) || 'Unknown', 14, y);
      doc.text(loan.loan_name?.slice(0, 15) || loan.id.slice(0, 8), 55, y);
      doc.text(currency(ccgOrig).slice(0, 12), 90, y, { align: 'right' });
      doc.text(currency(ccgInt).slice(0, 12), 125, y, { align: 'right' });
      doc.text(currency(xrcRev).slice(0, 12), 165, y, { align: 'right' });
      doc.text(currency(totalRev).slice(0, 12), 200, y, { align: 'right' });
      y += 5;
    });

    doc.save(`CCG_Income_Statement_${new Date().toISOString().slice(0, 10)}.pdf`);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <p className="text-gray-600">Loading reports data...</p>
      </div>
    );
  }

  const activeLoans = loans.filter(l => l.status === 'active');
  const totalPrincipal = activeLoans.reduce((sum, l) => sum + loanBalance(l.id), 0);
  const totalInterestDue = activeLoans.reduce((sum, l) => sum + interestDue(l.id), 0);
  const totalFeesDue = activeLoans.reduce((sum, l) => sum + feesDue(l.id), 0);

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white border-b">
        <div className="max-w-7xl mx-auto px-4 py-4 flex items-center justify-between">
          <button
            onClick={onBack}
            className="text-sm text-gray-600 hover:text-gray-900"
          >
            ← Back to Dashboard
          </button>
          <h1 className="text-2xl font-bold text-gray-900">Reports</h1>
          <div className="w-32"></div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-6 space-y-6">
        <div className="bg-white rounded-2xl shadow p-6 border border-gray-100">
          <h2 className="text-xl font-semibold text-gray-900 mb-4">Quick Statistics</h2>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="bg-blue-50 rounded-xl p-4">
              <p className="text-sm text-blue-600 font-medium">Active Loans</p>
              <p className="text-2xl font-bold text-blue-900">{activeLoans.length}</p>
            </div>
            <div className="bg-green-50 rounded-xl p-4">
              <p className="text-sm text-green-600 font-medium">Total Principal</p>
              <p className="text-2xl font-bold text-green-900">{currency(totalPrincipal)}</p>
            </div>
            <div className="bg-amber-50 rounded-xl p-4">
              <p className="text-sm text-amber-600 font-medium">Interest Due</p>
              <p className="text-2xl font-bold text-amber-900">{currency(totalInterestDue)}</p>
            </div>
            <div className="bg-red-50 rounded-xl p-4">
              <p className="text-sm text-red-600 font-medium">Fees Due</p>
              <p className="text-2xl font-bold text-red-900">{currency(totalFeesDue)}</p>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl shadow p-6 border border-gray-100">
          <h2 className="text-xl font-semibold text-gray-900 mb-4">Available Reports</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <button
              onClick={generatePortfolioSummary}
              className="flex items-center gap-3 p-4 border-2 border-gray-200 rounded-xl hover:border-blue-500 hover:bg-blue-50 transition-colors text-left"
            >
              <FileText className="w-6 h-6 text-blue-600" />
              <div className="flex-1">
                <h3 className="font-semibold text-gray-900">Portfolio Summary</h3>
                <p className="text-sm text-gray-600">Complete overview of all loans, facilities, and metrics</p>
              </div>
              <Download className="w-5 h-5 text-gray-400" />
            </button>

            <button
              onClick={generateTransactionReport}
              className="flex items-center gap-3 p-4 border-2 border-gray-200 rounded-xl hover:border-green-500 hover:bg-green-50 transition-colors text-left"
            >
              <FileText className="w-6 h-6 text-green-600" />
              <div className="flex-1">
                <h3 className="font-semibold text-gray-900">Transaction Report</h3>
                <p className="text-sm text-gray-600">Recent transaction history across all loans</p>
              </div>
              <Download className="w-5 h-5 text-gray-400" />
            </button>

            <button
              onClick={generateCCGIncomeStatement}
              className="flex items-center gap-3 p-4 border-2 border-gray-200 rounded-xl hover:border-purple-500 hover:bg-purple-50 transition-colors text-left"
            >
              <FileText className="w-6 h-6 text-purple-600" />
              <div className="flex-1">
                <h3 className="font-semibold text-gray-900">CCG Servicer Income Statement</h3>
                <p className="text-sm text-gray-600">CCG vs XRC revenue breakdown with fee splits</p>
              </div>
              <Download className="w-5 h-5 text-gray-400" />
            </button>
          </div>
        </div>
      </main>
    </div>
  );
};

export default Reports;
