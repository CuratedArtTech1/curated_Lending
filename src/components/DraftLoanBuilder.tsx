import React, { useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import { toUSD, usdStr, fromUSD, pctLabel, bpsToDecimal } from '../lib/money';
import {
  generateArtworkValuationPDF,
  generateLoanTermsPDF,
  generateFundingStatementPDF,
  generateCombinedLoanPackagePDF,
  generateLenderIncomeStatementPDF,
  generateProceedsSchedulePDF,
  generateCompleteLoanPackageWithFactSheets
} from '../lib/draftLoanPdf';
import { ArtworkEditor } from './ArtworkEditor';
import { generateArtworkFactSheet } from '../lib/artworkFactSheet';
import { Edit, FileText } from 'lucide-react';
import jsPDF from 'jspdf';
import type { Borrower, Loan, Artwork, Settings, LenderFacility } from '../types';

interface OverrideRowProps {
  label: string;
  autoValue: string | number;
  overridden: boolean;
  setOverridden: (value: boolean) => void;
  value: string;
  setValue: (value: string) => void;
  display?: (v: any) => string;
  inputType?: string;
  help?: string;
}

function OverrideRow({
  label,
  autoValue,
  overridden,
  setOverridden,
  value,
  setValue,
  display = (v) => String(v),
  inputType = 'text',
  help,
}: OverrideRowProps) {
  return (
    <div>
      <div className="flex items-center justify-between">
        <label className="text-sm text-gray-600">{label}</label>
        <div className="flex items-center gap-2">
          <span
            className={`text-xs px-2 py-0.5 rounded ${
              overridden ? 'bg-amber-100 text-amber-800' : 'bg-gray-100 text-gray-700'
            }`}
          >
            {overridden ? 'Overridden' : 'Auto'}
          </span>
          <button
            type="button"
            className="text-xs underline hover:text-blue-600"
            onClick={() => setOverridden(!overridden)}
          >
            {overridden ? 'Use auto' : 'Override'}
          </button>
        </div>
      </div>
      <input
        type={inputType}
        className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm mt-1 focus:ring-2 focus:ring-blue-500 focus:border-transparent"
        readOnly={!overridden}
        value={overridden ? value : display(autoValue)}
        onChange={(e) => overridden && setValue(e.target.value)}
      />
      {help && <p className="text-xs text-gray-500 mt-1">{help}</p>}
    </div>
  );
}

interface SectionProps {
  title: string;
  right?: React.ReactNode;
  children: React.ReactNode;
}

const Section = ({ title, right, children }: SectionProps) => (
  <div className="bg-white rounded-2xl shadow p-5 mb-6 border border-gray-100">
    <div className="flex items-center justify-between mb-4">
      <h2 className="text-lg font-semibold">{title}</h2>
      {right}
    </div>
    {children}
  </div>
);

function useDebounce<T extends (...args: any[]) => any>(fn: T, ms = 500) {
  const timeout = useRef<NodeJS.Timeout | null>(null);
  return (...args: Parameters<T>) => {
    if (timeout.current) clearTimeout(timeout.current);
    timeout.current = setTimeout(() => fn(...args), ms);
  };
}

export default function DraftLoanBuilder() {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [borrowers, setBorrowers] = useState<Borrower[]>([]);
  const [facilities, setFacilities] = useState<LenderFacility[]>([]);

  const [borrowerId, setBorrowerId] = useState('');
  const [availableArtworks, setAvailableArtworks] = useState<Artwork[]>([]);
  const [assignedArtworks, setAssignedArtworks] = useState<Artwork[]>([]);
  const [selectedArtworkId, setSelectedArtworkId] = useState('');

  const [loan, setLoan] = useState<Loan | null>(null);

  const [prepaidInterestMonths, setPrepaidInterestMonths] = useState(1);
  const [prepaidFeesUSD, setPrepaidFeesUSD] = useState('0');
  const [prepaidFeesNote, setPrepaidFeesNote] = useState('');

  const [spreadPct, setSpreadPct] = useState('5.00');
  const [overridePrime, setOverridePrime] = useState(false);
  const [primeRateOverride, setPrimeRateOverride] = useState('');

  const [overrideLtv, setOverrideLtv] = useState(false);
  const [ltvPctOverride, setLtvPctOverride] = useState('');

  const [principalUSD, setPrincipalUSD] = useState('');

  const [origFeePct, setOrigFeePct] = useState('2.00');

  const [overrideReason, setOverrideReason] = useState('');

  const [deployFacilityId, setDeployFacilityId] = useState('');
  const [deploymentDate, setDeploymentDate] = useState(new Date().toISOString().split('T')[0]);
  const [editingLoanName, setEditingLoanName] = useState(false);
  const [editedLoanName, setEditedLoanName] = useState('');
  const [showNewArtworkForm, setShowNewArtworkForm] = useState(false);
  const [newArtworkTitle, setNewArtworkTitle] = useState('');
  const [newArtworkArtist, setNewArtworkArtist] = useState('');
  const [newArtworkMaterials, setNewArtworkMaterials] = useState('');
  const [newArtworkDimensions, setNewArtworkDimensions] = useState('');
  const [newArtworkValue, setNewArtworkValue] = useState('');
  const [interestFrequency, setInterestFrequency] = useState<'monthly' | 'quarterly'>('monthly');

  const [editingArtwork, setEditingArtwork] = useState<Artwork | null>(null);
  const [showArtworkEditor, setShowArtworkEditor] = useState(false);

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    if (!borrowerId) {
      setAvailableArtworks([]);
      setAssignedArtworks([]);
      setLoan(null);
      return;
    }
    loadArtworks(borrowerId);
    checkForExistingDraft(borrowerId);
  }, [borrowerId]);

  const checkForExistingDraft = async (borrowerId: string) => {
    const { data } = await supabase
      .from('loans')
      .select('*')
      .eq('borrower_id', borrowerId)
      .eq('status', 'draft')
      .is('facility_id', null)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (data) {
      setLoan(data);
    }
  };

  useEffect(() => {
    if (loan) {
      loadAssignedArtworks();
      const prepaidFeesValue = toUSD(loan.prepaid_fees_cents || 0);
      setPrepaidFeesUSD(prepaidFeesValue % 1 === 0 ? prepaidFeesValue.toFixed(0) : prepaidFeesValue.toFixed(2));
      setPrepaidFeesNote(loan.prepaid_fees_note || '');
      setPrepaidInterestMonths(loan.prepaid_interest_months || 1);
      const principalValue = toUSD(loan.principal_cents || 0);
      setPrincipalUSD(principalValue % 1 === 0 ? principalValue.toFixed(0) : principalValue.toFixed(2));
      setInterestFrequency(loan.interest_frequency || 'monthly');
    }
  }, [loan]);

  const loadData = async () => {
    const { data: settingsData } = await supabase.from('settings').select('*').limit(1).single();
    if (settingsData) setSettings(settingsData);

    const { data: borrowersData } = await supabase
      .from('borrowers')
      .select('*')
      .order('name');
    if (borrowersData) setBorrowers(borrowersData);

    const { data: facilitiesData } = await supabase
      .from('lender_facilities')
      .select('*')
      .eq('status', 'active')
      .order('name');
    if (facilitiesData) setFacilities(facilitiesData);
  };

  const loadArtworks = async (borrowerId: string) => {
    const { data: allArtworks } = await supabase
      .from('artworks')
      .select('*')
      .eq('owner', borrowerId);

    if (!allArtworks) return;

    const { data: assignedArtworkIds } = await supabase
      .from('loan_artworks')
      .select('artwork_id, loan_id')
      .in('artwork_id', allArtworks.map(a => a.id));

    const assignedIds = new Set(
      (assignedArtworkIds || []).map(la => la.artwork_id)
    );

    const assigned = allArtworks.filter(a => assignedIds.has(a.id));
    const available = allArtworks.filter(a => !assignedIds.has(a.id));

    setAvailableArtworks(available);
    if (loan) {
      const loanArtworkIds = new Set(
        (assignedArtworkIds || [])
          .filter(la => la.loan_id === loan.id)
          .map(la => la.artwork_id)
      );
      setAssignedArtworks(allArtworks.filter(a => loanArtworkIds.has(a.id)));
    }
  };

  const loadAssignedArtworks = async () => {
    if (!loan) return;

    const { data: loanArtworks } = await supabase
      .from('loan_artworks')
      .select('artwork_id')
      .eq('loan_id', loan.id);

    if (!loanArtworks) return;

    const artworkIds = loanArtworks.map(la => la.artwork_id);
    if (artworkIds.length === 0) {
      setAssignedArtworks([]);
      return;
    }

    const { data: artworks } = await supabase
      .from('artworks')
      .select('*')
      .in('id', artworkIds);

    if (artworks) setAssignedArtworks(artworks);
  };

  const sumValuationsCents = useMemo(() => {
    return assignedArtworks.reduce((total, artwork) => {
      return total + fromUSD(artwork.appraised_value || 0);
    }, 0);
  }, [assignedArtworks]);

  const systemPrimeBps = Number(settings?.prime_rate_bps || 0);
  const effectivePrimeBps = overridePrime
    ? Math.round(Number(primeRateOverride || 0) * 100)
    : systemPrimeBps;
  const spreadBps = Math.round(Number(spreadPct || 0) * 100);
  const rateBps = effectivePrimeBps + spreadBps;

  const baseLtv = 45;
  const ltvPct = overrideLtv ? Number(ltvPctOverride || baseLtv) : baseLtv;

  const principalCents = principalUSD ? fromUSD(principalUSD) : 0;
  const maxPrincipalCents = Math.floor(sumValuationsCents * (ltvPct / 100));
  const currentLtvPct = sumValuationsCents > 0 ? (principalCents / sumValuationsCents) * 100 : 0;

  const origFeeBps = Math.round(Number(origFeePct || 0) * 100);
  const originationFeeCents = Math.round(principalCents * (origFeeBps / 10000));

  const monthlyRate = rateBps / 10000 / 12;
  const prepaidInterestCents = Math.round(
    principalCents * monthlyRate * Number(prepaidInterestMonths || 0)
  );
  const prepaidFeesCents = prepaidFeesUSD ? fromUSD(prepaidFeesUSD) : 0;
  const totalDeductionsCents = originationFeeCents + prepaidInterestCents + prepaidFeesCents;
  const netFundingCents = principalCents - totalDeductionsCents;

  const canCreateDraft = borrowerId && assignedArtworks.length > 0;

  const buildPayload = () => ({
    interest_rate_bps: rateBps,
    interest_rate_override_bps: rateBps,
    prime_rate_bps: effectivePrimeBps,
    spread_bps: spreadBps,
    prime_rate_override_bps: overridePrime ? effectivePrimeBps : null,
    ltv_pct: ltvPct,
    ltv_override_pct: overrideLtv ? ltvPct : null,
    principal_cents: principalCents,
    principal_override_cents: principalCents,
    prepaid_interest_months: prepaidInterestMonths,
    prepaid_fees_cents: fromUSD(prepaidFeesUSD),
    prepaid_fees_note: prepaidFeesNote,
    origination_fee_bps: origFeeBps,
    origination_fee_override_bps: origFeeBps,
    origination_fee_cents: originationFeeCents,
    interest_frequency: interestFrequency,
    override_reason:
      overrideLtv
        ? overrideReason
        : null,
  });

  const debouncedPersist = useDebounce(async () => {
    if (!loan) return;

    const payload = buildPayload();
    const newVersion = (loan.version || 1) + 1;

    const { data, error } = await supabase
      .from('loans')
      .update({ ...payload, version: newVersion, updated_at: new Date().toISOString() })
      .eq('id', loan.id)
      .eq('version', loan.version)
      .select()
      .single();

    if (data && !error) {
      setLoan(data);
    }
  }, 600);

  const assignArtwork = async () => {
    if (!selectedArtworkId) {
      alert('Please select an artwork to assign.');
      return;
    }

    if (!loan) {
      alert('Please create a draft loan first.');
      return;
    }

    const { error } = await supabase.from('loan_artworks').insert({
      loan_id: loan.id,
      artwork_id: selectedArtworkId,
    });

    if (error) {
      alert(`Error assigning artwork: ${error.message}`);
      return;
    }

    setSelectedArtworkId('');
    await loadArtworks(borrowerId);
    await loadAssignedArtworks();
  };

  const unassignArtwork = async (artworkId: string) => {
    if (!loan) return;

    const { error } = await supabase
      .from('loan_artworks')
      .delete()
      .eq('loan_id', loan.id)
      .eq('artwork_id', artworkId);

    if (error) {
      alert(`Error unassigning artwork: ${error.message}`);
      return;
    }

    await loadArtworks(borrowerId);
    await loadAssignedArtworks();
  };

  const handleNewArtworkCreated = async () => {
    if (!borrowerId || !newArtworkTitle || !newArtworkArtist || !newArtworkValue) {
      alert('Please fill in all required fields (Title, Artist, Appraised Value)');
      return;
    }

    const borrower = borrowers.find(b => b.id === borrowerId);
    const { data, error } = await supabase
      .from('artworks')
      .insert({
        owner: borrower?.name || '',
        title: newArtworkTitle,
        artist: newArtworkArtist,
        materials: newArtworkMaterials || null,
        dimensions: newArtworkDimensions || null,
        appraised_value: newArtworkValue
      })
      .select()
      .single();

    if (error) {
      alert(`Error creating artwork: ${error.message}`);
      return;
    }

    if (data && loan) {
      const { error: assignError } = await supabase
        .from('loan_artworks')
        .insert({ loan_id: loan.id, artwork_id: data.id });

      if (assignError) {
        alert(`Artwork created but could not assign to loan: ${assignError.message}`);
      }
    }

    setNewArtworkTitle('');
    setNewArtworkArtist('');
    setNewArtworkMaterials('');
    setNewArtworkDimensions('');
    setNewArtworkValue('');
    setShowNewArtworkForm(false);

    await loadArtworks(borrowerId);
    await loadAssignedArtworks();
    alert('Artwork created and automatically assigned to this loan!');
  };

  const createDraft = async () => {
    if (!borrowerId) {
      alert('Please select a borrower first.');
      return;
    }

    const payload = {
      borrower_id: borrowerId,
      status: 'draft',
      loan_name: `Draft Loan - ${new Date().toLocaleDateString()}`,
      rate_type: 'floating',
      spread: 5,
      principal: toUSD(principalCents),
      ...buildPayload(),
    };

    const { data, error } = await supabase.from('loans').insert(payload).select().single();

    if (error) {
      alert(`Error creating loan: ${error.message}`);
      return;
    }

    if (data) {
      setLoan(data);
      alert('Draft loan created. Now assign artworks to this loan.');
    }
  };

  const deleteDraft = async () => {
    if (!loan) return;

    if (!confirm(`Are you sure you want to delete this draft loan? This will also remove all artwork assignments for this loan.`)) {
      return;
    }

    const { error: artworksError } = await supabase
      .from('loan_artworks')
      .delete()
      .eq('loan_id', loan.id);

    if (artworksError) {
      alert(`Error deleting loan artworks: ${artworksError.message}`);
      return;
    }

    const { error: loanError } = await supabase
      .from('loans')
      .delete()
      .eq('id', loan.id);

    if (loanError) {
      alert(`Error deleting loan: ${loanError.message}`);
      return;
    }

    setLoan(null);
    setAssignedArtworks([]);
    alert('Draft loan deleted successfully.');
  };

  const updateLoanName = async () => {
    if (!loan) return;
    if (!editedLoanName.trim()) {
      alert('Loan name cannot be empty.');
      return;
    }

    const { error } = await supabase
      .from('loans')
      .update({ loan_name: editedLoanName.trim() })
      .eq('id', loan.id);

    if (error) {
      alert(`Error updating loan name: ${error.message}`);
      return;
    }

    setLoan({ ...loan, loan_name: editedLoanName.trim() });
    setEditingLoanName(false);
  };

  const saveDraft = async () => {
    if (!loan) {
      return createDraft();
    }

    const payload = buildPayload();
    const newVersion = (loan.version || 1) + 1;

    const { data, error } = await supabase
      .from('loans')
      .update({ ...payload, version: newVersion, updated_at: new Date().toISOString() })
      .eq('id', loan.id)
      .eq('version', loan.version)
      .select()
      .single();

    if (error || !data) {
      alert('This loan was modified elsewhere. Reload and try again.');
      return;
    }

    setLoan(data);
    alert('Draft saved.');
  };

  const deploy = async () => {
    if (!loan) {
      alert('Save draft first.');
      return;
    }

    if (!deployFacilityId) {
      alert('Select a facility to deploy.');
      return;
    }

    if (!deploymentDate) {
      alert('Please select a deployment date.');
      return;
    }

    if (overrideLtv && !overrideReason) {
      alert('Provide an override reason before deploying.');
      return;
    }

    const requestId = crypto.randomUUID();
    const newVersion = (loan.version || 1) + 1;

    try {
      // 1. Update loan status to active
      const { error: loanError } = await supabase
        .from('loans')
        .update({
          status: 'active',
          facility_id: deployFacilityId,
          version: newVersion,
          start_date: deploymentDate,
          last_accrual_date: deploymentDate
        })
        .eq('id', loan.id)
        .eq('version', loan.version);

      if (loanError) throw loanError;

      // 2. Create facility draw transaction (principal amount - what facility pays out)
      const { error: facilityTxError } = await supabase.from('facility_transactions').insert({
        facility_id: deployFacilityId,
        date: deploymentDate,
        type: 'draw',
        amount: toUSD(principalCents),
        note: `Loan deployment and funding for ${loan.loan_name}`,
      });

      if (facilityTxError) throw facilityTxError;

      // 3. Create loan advance transaction (principal only)
      const { error: loanTxError } = await supabase.from('transactions').insert({
        loan_id: loan.id,
        date: deploymentDate,
        type: 'advance',
        amount: toUSD(principalCents),
        note: `Initial funding - Principal: ${usdStr(principalCents)}, Origination Fee: ${usdStr(
          originationFeeCents
        )}, Prepaid Interest: ${usdStr(prepaidInterestCents)}, Prepaid Fees: ${usdStr(prepaidFeesCents)}, Net Proceeds: ${usdStr(netFundingCents)}`,
        request_id: requestId,
      });

      if (loanTxError) throw loanTxError;

      // 4. Create initial interest rate change record
      const { error: rateChangeError } = await supabase.from('interest_rate_changes').insert({
        loan_id: loan.id,
        effective_date: deploymentDate,
        rate_type: 'floating',
        prime_rate: effectivePrimeBps / 100,
        spread: Number(spreadPct || 0),
        note: 'Initial rate at loan deployment'
      });

      if (rateChangeError) throw rateChangeError;

      // 5. Reload loan data
      const { data: updatedLoan } = await supabase
        .from('loans')
        .select('*')
        .eq('id', loan.id)
        .single();

      if (updatedLoan) setLoan(updatedLoan);

      alert(`✅ Loan deployed and funded successfully!\n\n` +
            `Principal: ${usdStr(principalCents)}\n` +
            `Origination Fee: ${usdStr(originationFeeCents)}\n` +
            `Prepaid Interest: ${usdStr(prepaidInterestCents)}\n` +
            `Prepaid Fees: ${usdStr(prepaidFeesCents)}\n` +
            `Net to Borrower: ${usdStr(netFundingCents)}\n\n` +
            `All transactions recorded.`);
    } catch (error: any) {
      alert(`Error deploying loan: ${error.message}`);
      console.error('Deploy error:', error);
    }
  };

  const downloadProceedsSchedule = () => {
    if (!borrowerId) return;

    const borrower = borrowers.find(b => b.id === borrowerId);
    if (!borrower) return;

    const pdf = generateProceedsSchedulePDF({
      borrower,
      projectedFunding: principalCents,
      originationFee: originationFeeCents,
      prepaidInterest: prepaidInterestCents,
      prepaidFees: prepaidFeesCents,
      prepaidFeesNote,
      netProceeds: netFundingCents,
      principal: principalCents,
      interestRate: rateBps,
      ltvPct,
      totalAppraisedValue: sumValuationsCents,
      rateType: loan?.rate_type || 'floating',
      primeRate: effectivePrimeBps / 100,
      spread: Number(spreadPct || 0)
    });

    pdf.save(`Proceeds_Schedule_${borrower.name.replace(/\s+/g, '_')}_${new Date().toISOString().split('T')[0]}.pdf`);
  };

  const downloadArtworkValuation = () => {
    if (!loan || !borrowerId) return;

    const borrower = borrowers.find(b => b.id === borrowerId);
    if (!borrower) return;

    const totalAppraisedValue = assignedArtworks.reduce((sum, a) => sum + a.appraised_value, 0);

    const pdf = generateArtworkValuationPDF({
      loan,
      borrower,
      artworks: assignedArtworks,
      totalAppraisedValue
    });

    pdf.save(`Artwork_Valuation_${loan.loan_name || loan.id.slice(0, 8)}.pdf`);
  };

  const downloadLoanTerms = () => {
    if (!loan || !borrowerId) return;

    const borrower = borrowers.find(b => b.id === borrowerId);
    if (!borrower) return;

    const totalAppraisedValue = assignedArtworks.reduce((sum, a) => sum + a.appraised_value, 0);

    const pdf = generateLoanTermsPDF({
      loan,
      borrower,
      artworks: assignedArtworks,
      totalAppraisedValue
    });

    pdf.save(`Loan_Terms_${loan.loan_name || loan.id.slice(0, 8)}.pdf`);
  };

  const downloadFundingStatement = () => {
    if (!loan || !borrowerId) return;

    const borrower = borrowers.find(b => b.id === borrowerId);
    if (!borrower) return;

    const totalAppraisedValue = assignedArtworks.reduce((sum, a) => sum + a.appraised_value, 0);

    const pdf = generateFundingStatementPDF({
      loan,
      borrower,
      artworks: assignedArtworks,
      totalAppraisedValue,
      settings
    });

    pdf.save(`Funding_Statement_${loan.loan_name || loan.id.slice(0, 8)}.pdf`);
  };

  const downloadCompletePackage = async () => {
    if (!loan || !borrowerId) return;

    const borrower = borrowers.find(b => b.id === borrowerId);
    if (!borrower) return;

    const totalAppraisedValue = assignedArtworks.reduce((sum, a) => sum + a.appraised_value, 0);

    alert('Generating complete loan package with fact sheets... This may take a moment.');

    try {
      const pdfs = await generateCompleteLoanPackageWithFactSheets({
        loan,
        borrower,
        artworks: assignedArtworks,
        totalAppraisedValue
      });

      const loanPrefix = loan.loan_name || loan.id.slice(0, 8);

      // Download main package
      const mainUrl = URL.createObjectURL(pdfs[0]);
      const mainLink = document.createElement('a');
      mainLink.href = mainUrl;
      mainLink.download = `${loanPrefix}_Complete_Package.pdf`;
      mainLink.click();
      URL.revokeObjectURL(mainUrl);

      // Download fact sheets
      for (let i = 0; i < assignedArtworks.length; i++) {
        const artwork = assignedArtworks[i];
        const factSheetBlob = pdfs[i + 1];
        if (factSheetBlob) {
          setTimeout(() => {
            const url = URL.createObjectURL(factSheetBlob);
            const link = document.createElement('a');
            link.href = url;
            link.download = `${loanPrefix}_FactSheet_${artwork.artist.replace(/[^a-zA-Z0-9]/g, '_')}_${artwork.title.replace(/[^a-zA-Z0-9]/g, '_')}.pdf`;
            link.click();
            URL.revokeObjectURL(url);
          }, i * 500); // Stagger downloads
        }
      }

      alert(`Complete! Downloaded ${pdfs.length} files (1 main package + ${assignedArtworks.length} fact sheets)`);
    } catch (error: any) {
      alert(`Error generating package: ${error.message}`);
    }
  };

  const downloadLenderIncomeStatement = () => {
    if (!loan || !borrowerId) return;

    const borrower = borrowers.find(b => b.id === borrowerId);
    if (!borrower) return;

    const totalAppraisedValue = assignedArtworks.reduce((sum, a) => sum + a.appraised_value, 0);

    const pdf = generateLenderIncomeStatementPDF({
      loan,
      borrower,
      artworks: assignedArtworks,
      totalAppraisedValue,
      settings
    });

    pdf.save(`Lender_Income_Statement_${loan.loan_name || loan.id.slice(0, 8)}.pdf`);
  };

  const downloadBorrowerIncomeStatement = () => {
    try {
      if (!loan || !borrowerId) {
        alert('Please create a draft loan and select a borrower first');
        return;
      }

      const borrower = borrowers.find(b => b.id === borrowerId);
      if (!borrower) {
        alert('Borrower not found');
        return;
      }

      const doc = new jsPDF();
      let y = 20;

      doc.setFontSize(16);
      doc.setFont('helvetica', 'bold');
      doc.text('BORROWER INCOME STATEMENT', 105, y, { align: 'center' });
      y += 8;
      doc.setFontSize(12);
      doc.text('Projected Annual Income & Expenses', 105, y, { align: 'center' });
      y += 15;

      doc.setFontSize(11);
      doc.setFont('helvetica', 'normal');
      doc.text(`Borrower: ${borrower.name}`, 14, y);
      y += 6;
      doc.text(`Statement Date: ${new Date().toISOString().slice(0, 10)}`, 14, y);
      y += 6;
      doc.text(`Loan: ${loan.loan_name || loan.id.slice(0, 8)}`, 14, y);
      y += 12;

      const add = (label: string, value: string, bold = false) => {
        doc.setFont('helvetica', bold ? 'bold' : 'normal');
        doc.text(label, 14, y);
        doc.text(value, 200, y, { align: 'right' });
        y += 6;
      };

      const principal = principalCents / 100;
      const origFee = originationFeeCents / 100;
      const annualRate = rateBps / 10000;
      const monthlyInterest = (principal * annualRate) / 12;
      const annualInterest = monthlyInterest * 12;

      doc.setFontSize(12);
      doc.setFont('helvetica', 'bold');
      doc.text('LOAN DETAILS', 14, y);
      y += 8;

      doc.setFontSize(10);
      add('Principal Amount:', `$${principal.toLocaleString('en-US', { minimumFractionDigits: 2 })}`);
      add('Interest Rate (APR):', `${(rateBps / 100).toFixed(2)}%`);
      add('Interest Frequency:', loan.interest_frequency || 'monthly');
      y += 4;

      doc.setFontSize(12);
      doc.setFont('helvetica', 'bold');
      doc.text('ONE-TIME COSTS (AT CLOSING)', 14, y);
      y += 8;

      doc.setFontSize(10);
      add('Origination Fee:', `$${origFee.toLocaleString('en-US', { minimumFractionDigits: 2 })}`);
      y += 4;

      doc.setFontSize(12);
      doc.setFont('helvetica', 'bold');
      doc.text('PROJECTED ANNUAL EXPENSES', 14, y);
      y += 8;

      doc.setFontSize(10);
      add('Annual Interest Expense:', `$${annualInterest.toLocaleString('en-US', { minimumFractionDigits: 2 })}`);
      add('Monthly Interest Payment:', `$${monthlyInterest.toLocaleString('en-US', { minimumFractionDigits: 2 })}`);
      y += 4;

      doc.line(14, y, 200, y);
      y += 5;
      add('Total Annual Loan Costs:', `$${annualInterest.toLocaleString('en-US', { minimumFractionDigits: 2 })}`, true);
      y += 10;

      doc.setFontSize(9);
      doc.setFont('helvetica', 'normal');
      doc.text('This statement shows projected annual costs based on the current loan terms.', 14, y);
      y += 5;
      doc.text('Actual costs may vary based on principal balance changes and interest accrual.', 14, y);

      doc.save(`Borrower_Income_Statement_${loan.loan_name || loan.id.slice(0, 8)}.pdf`);
    } catch (error) {
      console.error('Error generating Borrower Income Statement:', error);
      alert(`Failed to generate Borrower Income Statement: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  };

  const downloadBorrowerBalanceSheet = () => {
    try {
      if (!loan || !borrowerId) {
        alert('Please create a draft loan and select a borrower first');
        return;
      }

      const borrower = borrowers.find(b => b.id === borrowerId);
      if (!borrower) {
        alert('Borrower not found');
        return;
      }

      const doc = new jsPDF();
      let y = 20;

      doc.setFontSize(16);
      doc.setFont('helvetica', 'bold');
      doc.text('BORROWER BALANCE SHEET', 105, y, { align: 'center' });
      y += 8;
      doc.setFontSize(12);
      doc.text('Projected Loan Position', 105, y, { align: 'center' });
      y += 15;

      doc.setFontSize(11);
      doc.setFont('helvetica', 'normal');
      doc.text(`Borrower: ${borrower.name}`, 14, y);
      y += 6;
      doc.text(`Statement Date: ${new Date().toISOString().slice(0, 10)}`, 14, y);
      y += 6;
      doc.text(`Loan: ${loan.loan_name || loan.id.slice(0, 8)}`, 14, y);
      y += 12;

      const add = (label: string, value: string, bold = false) => {
        doc.setFont('helvetica', bold ? 'bold' : 'normal');
        doc.text(label, 14, y);
        doc.text(value, 200, y, { align: 'right' });
        y += 6;
      };

      const totalCollateralValue = sumValuationsCents / 100;
      const principal = principalCents / 100;
      const origFee = originationFeeCents / 100;
      const prepaidInt = prepaidInterestCents / 100;
      const prepaidFee = prepaidFeesCents / 100;
      const netProceeds = netFundingCents / 100;

      doc.setFontSize(12);
      doc.setFont('helvetica', 'bold');
      doc.text('ASSETS', 14, y);
      y += 8;

      doc.setFontSize(10);
      add('Collateral (Artwork Appraised Value):', `$${totalCollateralValue.toLocaleString('en-US', { minimumFractionDigits: 2 })}`);
      y += 4;

      doc.line(14, y, 200, y);
      y += 5;
      add('Total Assets:', `$${totalCollateralValue.toLocaleString('en-US', { minimumFractionDigits: 2 })}`, true);
      y += 10;

      doc.setFontSize(12);
      doc.setFont('helvetica', 'bold');
      doc.text('LIABILITIES', 14, y);
      y += 8;

      doc.setFontSize(10);
      add('Principal Amount Due:', `$${principal.toLocaleString('en-US', { minimumFractionDigits: 2 })}`);
      y += 4;

      doc.line(14, y, 200, y);
      y += 5;
      add('Total Liabilities:', `$${principal.toLocaleString('en-US', { minimumFractionDigits: 2 })}`, true);
      y += 10;

      doc.setFontSize(12);
      doc.setFont('helvetica', 'bold');
      doc.text('FUNDING SUMMARY', 14, y);
      y += 8;

      doc.setFontSize(10);
      add('Gross Loan Amount:', `$${principal.toLocaleString('en-US', { minimumFractionDigits: 2 })}`);
      add('Less: Origination Fee:', `($${origFee.toLocaleString('en-US', { minimumFractionDigits: 2 })})`);
      add('Less: Prepaid Interest:', `($${prepaidInt.toLocaleString('en-US', { minimumFractionDigits: 2 })})`);
      add('Less: Prepaid Fees:', `($${prepaidFee.toLocaleString('en-US', { minimumFractionDigits: 2 })})`);
      y += 2;
      doc.line(14, y, 200, y);
      y += 5;
      add('Net Proceeds to Borrower:', `$${netProceeds.toLocaleString('en-US', { minimumFractionDigits: 2 })}`, true);
      y += 10;

      doc.setFontSize(12);
      doc.setFont('helvetica', 'bold');
      doc.text('LOAN METRICS', 14, y);
      y += 8;

      doc.setFontSize(10);
      add('Loan-to-Value (LTV):', `${currentLtvPct.toFixed(2)}%`);
      add('Interest Rate (APR):', `${(rateBps / 100).toFixed(2)}%`);
      y += 10;

      doc.setFontSize(9);
      doc.setFont('helvetica', 'normal');
      doc.text('This balance sheet shows the projected initial position upon loan deployment.', 14, y);
      y += 5;
      doc.text('Actual balances will change based on advances, repayments, and interest accrual.', 14, y);

      doc.save(`Borrower_Balance_Sheet_${loan.loan_name || loan.id.slice(0, 8)}.pdf`);
    } catch (error) {
      console.error('Error generating Borrower Balance Sheet:', error);
      alert(`Failed to generate Borrower Balance Sheet: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  };

  useEffect(() => {
    if (loan) debouncedPersist();
  }, [
    prepaidInterestMonths,
    prepaidFeesUSD,
    prepaidFeesNote,
    spreadPct,
    ltvPctOverride,
    overrideLtv,
    principalUSD,
    origFeePct,
    overrideReason,
    overridePrime,
    primeRateOverride,
    interestFrequency,
  ]);

  return (
    <div className="max-w-5xl mx-auto p-6">
      {showArtworkEditor && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="max-w-4xl w-full">
            <ArtworkEditor
              artwork={editingArtwork}
              borrower={borrowers.find(b => b.id === borrowerId)}
              onSave={() => {
                setShowArtworkEditor(false);
                setEditingArtwork(null);
                loadArtworks(borrowerId);
                loadAssignedArtworks();
              }}
              onCancel={() => {
                setShowArtworkEditor(false);
                setEditingArtwork(null);
              }}
            />
          </div>
        </div>
      )}

      <h1 className="text-2xl font-bold mb-6">Curated Capital Group — Draft Loan Builder</h1>

      <Section title="1. Select Borrower">
        <div className="grid grid-cols-1 gap-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="text-sm text-gray-600">Borrower</label>
              <select
                className="w-full rounded-xl border px-3 py-2 text-sm"
                value={borrowerId}
                onChange={(e) => setBorrowerId(e.target.value)}
                disabled={!!loan}
              >
                <option value="">Select borrower…</option>
                {borrowers.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-end gap-2">
              {loan ? (
                <div className="flex flex-col gap-2 w-full">
                  <div className="px-4 py-2 rounded-xl bg-green-50 border border-green-200 text-sm">
                    <p className="text-green-800 font-medium">✓ Working on Existing Draft</p>
                    {editingLoanName ? (
                      <div className="flex gap-2 mt-2">
                        <input
                          type="text"
                          className="flex-1 px-2 py-1 text-xs border rounded"
                          value={editedLoanName}
                          onChange={(e) => setEditedLoanName(e.target.value)}
                          placeholder="Loan name"
                        />
                        <button
                          className="px-2 py-1 text-xs bg-green-600 text-white rounded hover:bg-green-700"
                          onClick={updateLoanName}
                        >
                          Save
                        </button>
                        <button
                          className="px-2 py-1 text-xs bg-gray-400 text-white rounded hover:bg-gray-500"
                          onClick={() => {
                            setEditingLoanName(false);
                            setEditedLoanName('');
                          }}
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2 mt-1">
                        <p className="text-xs text-green-600 flex-1">
                          {loan.loan_name} (v{loan.version})
                        </p>
                        <button
                          className="text-xs text-blue-600 hover:text-blue-800"
                          onClick={() => {
                            setEditedLoanName(loan.loan_name);
                            setEditingLoanName(true);
                          }}
                        >
                          Edit Name
                        </button>
                      </div>
                    )}
                  </div>
                  <div className="flex gap-2">
                    <button
                      className="flex-1 px-4 py-2 rounded-xl bg-gray-600 text-white text-sm hover:bg-gray-700"
                      onClick={() => {
                        setLoan(null);
                        setAssignedArtworks([]);
                      }}
                    >
                      Start New Draft
                    </button>
                    <button
                      className="px-4 py-2 rounded-xl bg-red-600 text-white text-sm hover:bg-red-700"
                      onClick={deleteDraft}
                    >
                      Delete Draft
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  className="px-4 py-2 rounded-xl bg-gray-800 text-white text-sm hover:bg-gray-900 disabled:opacity-50 disabled:cursor-not-allowed"
                  onClick={createDraft}
                  disabled={!borrowerId}
                >
                  Create New Draft Loan
                </button>
              )}
            </div>
          </div>

        </div>
      </Section>

      {loan && (
        <Section title="2. Assign Artworks">
          <div className="grid grid-cols-1 gap-4">
            <div className="flex items-center justify-between mb-3">
              <p className="text-sm text-gray-600">Add artworks to this loan as collateral</p>
              <button
                className="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-sm hover:bg-blue-700"
                onClick={() => setShowNewArtworkForm(!showNewArtworkForm)}
              >
                {showNewArtworkForm ? 'Cancel' : '+ Add New Artwork'}
              </button>
            </div>

            {showNewArtworkForm && (
              <div className="border border-blue-200 rounded-xl p-4 bg-blue-50 mb-4">
                <h3 className="font-semibold text-sm mb-3 text-blue-900">Create New Artwork</h3>
                <p className="text-xs text-blue-700 mb-3">
                  New artwork will be assigned to {borrowers.find(b => b.id === borrowerId)?.name}
                </p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="text-sm text-gray-700">Title *</label>
                    <input
                      type="text"
                      className="w-full rounded-xl border px-3 py-2 text-sm mt-1"
                      value={newArtworkTitle}
                      onChange={(e) => setNewArtworkTitle(e.target.value)}
                      placeholder="Artwork title"
                      required
                    />
                  </div>
                  <div>
                    <label className="text-sm text-gray-700">Artist *</label>
                    <input
                      type="text"
                      className="w-full rounded-xl border px-3 py-2 text-sm mt-1"
                      value={newArtworkArtist}
                      onChange={(e) => setNewArtworkArtist(e.target.value)}
                      placeholder="Artist name"
                      required
                    />
                  </div>
                  <div>
                    <label className="text-sm text-gray-700">Materials</label>
                    <input
                      type="text"
                      className="w-full rounded-xl border px-3 py-2 text-sm mt-1"
                      value={newArtworkMaterials}
                      onChange={(e) => setNewArtworkMaterials(e.target.value)}
                      placeholder="e.g., Oil on canvas"
                    />
                  </div>
                  <div>
                    <label className="text-sm text-gray-700">Dimensions</label>
                    <input
                      type="text"
                      className="w-full rounded-xl border px-3 py-2 text-sm mt-1"
                      value={newArtworkDimensions}
                      onChange={(e) => setNewArtworkDimensions(e.target.value)}
                      placeholder='e.g., 24" x 36"'
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="text-sm text-gray-700">Appraised Value (USD) *</label>
                    <input
                      type="text"
                      className="w-full rounded-xl border px-3 py-2 text-sm mt-1"
                      value={newArtworkValue}
                      onChange={(e) => {
                        const val = e.target.value.replace(/[^0-9.]/g, '');
                        setNewArtworkValue(val);
                      }}
                      onBlur={(e) => {
                        if (e.target.value && !isNaN(Number(e.target.value))) {
                          const formatted = Number(e.target.value).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
                          e.target.value = `$${formatted}`;
                        }
                      }}
                      onFocus={(e) => {
                        const val = e.target.value.replace(/[$,]/g, '');
                        e.target.value = val;
                      }}
                      placeholder="Enter amount (e.g., 1000000)"
                      required
                    />
                  </div>
                </div>
                <div className="flex gap-2 mt-4">
                  <button
                    className="px-4 py-2 rounded-xl bg-blue-600 text-white text-sm hover:bg-blue-700"
                    onClick={handleNewArtworkCreated}
                  >
                    Create Artwork
                  </button>
                  <button
                    className="px-4 py-2 rounded-xl bg-gray-300 text-gray-700 text-sm hover:bg-gray-400"
                    onClick={() => setShowNewArtworkForm(false)}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}

            {assignedArtworks.length > 0 && (
              <div>
                <label className="text-sm text-gray-600 block mb-2">Assigned to this Loan ({assignedArtworks.length})</label>
                <div className="border rounded-xl p-3 space-y-2">
                  {assignedArtworks.map((a) => (
                    <div key={a.id} className="flex items-center justify-between bg-gray-50 rounded-lg p-2">
                      {a.image_url && (
                        <img
                          src={a.image_url}
                          alt={a.title}
                          className="w-12 h-12 object-cover rounded border mr-2"
                        />
                      )}
                      <div className="flex-1">
                        <p className="text-sm font-medium">{a.title}</p>
                        <p className="text-xs text-gray-600">
                          by {a.artist} • {usdStr(fromUSD(a.appraised_value))}
                        </p>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          className="p-1 hover:bg-blue-100 rounded text-blue-600"
                          onClick={async () => {
                            try {
                              const borrower = borrowers.find(b => b.id === borrowerId);
                              const pdf = await generateArtworkFactSheet({
                                artwork: a,
                                borrower,
                                includeImage: true,
                              });
                              pdf.save(`${a.artist}_${a.title}_Fact_Sheet.pdf`);
                            } catch (error: any) {
                              alert(`Error generating fact sheet: ${error.message}`);
                            }
                          }}
                          title="Generate Fact Sheet"
                        >
                          <FileText className="w-4 h-4" />
                        </button>
                        <button
                          className="p-1 hover:bg-gray-200 rounded"
                          onClick={() => {
                            setEditingArtwork(a);
                            setShowArtworkEditor(true);
                          }}
                          title="Edit Artwork"
                        >
                          <Edit className="w-4 h-4" />
                        </button>
                        <button
                          className="text-xs text-red-600 hover:text-red-800 px-2 py-1"
                          onClick={() => unassignArtwork(a.id)}
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  ))}
                  <div className="border-t pt-2 mt-2">
                    <p className="text-sm font-medium">Total Collateral Value: {usdStr(sumValuationsCents)}</p>
                  </div>
                </div>
              </div>
            )}

            {assignedArtworks.length === 0 && (
              <p className="text-sm text-amber-700">
                No artworks assigned yet. Assign at least one artwork to calculate LTV and proceed.
              </p>
            )}
          </div>
        </Section>
      )}

      {loan && assignedArtworks.length > 0 && (
        <Section title="3. Configure Terms (fully editable with safe overrides)">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="text-sm text-gray-600">Prime Rate</label>
            <div className="flex items-center gap-3 mb-2">
              <span className="text-sm text-gray-700">
                {overridePrime ? 'Override: ' : 'System: '}{(effectivePrimeBps / 100).toFixed(2)}%
              </span>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={overridePrime}
                  onChange={(e) => {
                    setOverridePrime(e.target.checked);
                    if (!e.target.checked) setPrimeRateOverride('');
                  }}
                  className="rounded"
                />
                <span className="text-xs text-gray-600">Override Prime Rate</span>
              </label>
            </div>
            {overridePrime && (
              <input
                type="number"
                step="0.01"
                className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent mb-2"
                value={primeRateOverride}
                onChange={(e) => setPrimeRateOverride(e.target.value)}
                placeholder={(systemPrimeBps / 100).toFixed(2)}
                required={overridePrime}
              />
            )}
          </div>

          <div>
            <label className="text-sm text-gray-600">Interest Rate Spread (%) *</label>
            <div className="flex items-center gap-2">
              <span className="text-sm text-gray-600">Prime ({(effectivePrimeBps / 100).toFixed(2)}%) +</span>
              <input
                type="number"
                step="0.01"
                className="flex-1 rounded-xl border border-gray-300 px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                value={spreadPct}
                onChange={(e) => setSpreadPct(e.target.value)}
                placeholder="5.00"
                required
              />
              <span className="text-sm text-gray-600">%</span>
            </div>
            <p className="text-xs text-gray-500 mt-1">
              Total Rate: {(rateBps / 100).toFixed(2)}%
            </p>
          </div>

          <div>
            <label className="text-sm text-gray-600">Interest Frequency *</label>
            <select
              className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              value={interestFrequency}
              onChange={(e) => setInterestFrequency(e.target.value as 'monthly' | 'quarterly')}
              required
            >
              <option value="monthly">Monthly</option>
              <option value="quarterly">Quarterly</option>
            </select>
            <p className="text-xs text-gray-500 mt-1">
              How often interest is charged
            </p>
          </div>

          <OverrideRow
            label="LTV (%)"
            autoValue={baseLtv}
            overridden={overrideLtv}
            setOverridden={setOverrideLtv}
            value={ltvPctOverride}
            setValue={setLtvPctOverride}
            display={(v) => String(v)}
          />

          <div>
            <label className="text-sm text-gray-600">Principal (USD) *</label>
            <input
              type="text"
              className={`w-full rounded-xl border px-3 py-2 text-sm mt-1 focus:ring-2 focus:ring-blue-500 focus:border-transparent ${
                principalCents > maxPrincipalCents ? 'border-red-500 bg-red-50' : 'border-gray-300'
              }`}
              value={principalUSD}
              onChange={(e) => {
                const val = e.target.value.replace(/[^0-9.]/g, '');
                setPrincipalUSD(val);
              }}
              placeholder="Enter amount (e.g., 5000000)"
              required
            />
            <div className="flex items-center justify-between text-xs mt-1">
              <span className={principalCents > maxPrincipalCents ? 'text-red-600 font-semibold' : 'text-gray-500'}>
                LTV: {currentLtvPct > 0 ? currentLtvPct.toFixed(2) : '0.00'}% / {ltvPct}% max
              </span>
              <span className="text-gray-600">
                Max: {usdStr(maxPrincipalCents)}
              </span>
            </div>
            {principalCents > maxPrincipalCents && (
              <p className="text-xs text-red-600 mt-1 font-semibold">
                Principal exceeds {ltvPct}% LTV limit
              </p>
            )}
          </div>

          <div>
            <label className="text-sm text-gray-600">Prepaid interest (months)</label>
            <input
              type="number"
              min={0}
              className="w-full rounded-xl border px-3 py-2 text-sm"
              value={prepaidInterestMonths}
              onChange={(e) => setPrepaidInterestMonths(Number(e.target.value))}
            />
            <p className="text-xs text-gray-500 mt-1">
              Interest Amount: {usdStr(prepaidInterestCents)}
            </p>
          </div>

          <div>
            <label className="text-sm text-gray-600">Origination Fee (%) *</label>
            <input
              type="number"
              step="0.01"
              className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              value={origFeePct}
              onChange={(e) => setOrigFeePct(e.target.value)}
              placeholder="2.00"
              required
            />
            <p className="text-xs text-gray-500 mt-1">
              Fee Amount: {usdStr(originationFeeCents)}
            </p>
          </div>

          <div>
            <label className="text-sm text-gray-600">Prepaid fees (USD)</label>
            <input
              type="text"
              className="w-full rounded-xl border px-3 py-2 text-sm"
              value={prepaidFeesUSD}
              onChange={(e) => {
                const val = e.target.value.replace(/[^0-9.]/g, '');
                setPrepaidFeesUSD(val);
              }}
              placeholder="Enter amount (e.g., 5000)"
            />
          </div>

          <div>
            <label className="text-sm text-gray-600">Prepaid fees note (optional)</label>
            <input
              type="text"
              className="w-full rounded-xl border px-3 py-2 text-sm"
              value={prepaidFeesNote}
              onChange={(e) => setPrepaidFeesNote(e.target.value)}
              placeholder="e.g., Insurance, Storage fees, etc."
            />
            <p className="text-xs text-gray-500 mt-1">
              This note will appear on the proceeds schedule
            </p>
          </div>

          <div>
            <label className="text-sm text-gray-600">Origination Fee (USD)</label>
            <input
              className="w-full rounded-xl border px-3 py-2 text-sm"
              readOnly
              value={usdStr(originationFeeCents)}
            />
          </div>

          <div>
            <label className="text-sm text-gray-600">Total Deductions (USD)</label>
            <input
              className="w-full rounded-xl border px-3 py-2 text-sm bg-red-50 text-red-900"
              readOnly
              value={usdStr(totalDeductionsCents)}
            />
            <p className="text-xs text-gray-500 mt-1">
              Origination Fee ({usdStr(originationFeeCents)}) + Prepaid Interest ({usdStr(prepaidInterestCents)}) + Prepaid Fees ({usdStr(prepaidFeesCents)})
            </p>
          </div>

          <div>
            <label className="text-sm text-gray-600">Net Funding to Borrower (USD)</label>
            <input
              className="w-full rounded-xl border px-3 py-2 text-sm font-bold bg-green-50 text-green-900"
              readOnly
              value={usdStr(netFundingCents)}
            />
            <p className="text-xs text-gray-500 mt-1">
              Principal ({usdStr(principalCents)}) − Total Deductions ({usdStr(totalDeductionsCents)})
            </p>
          </div>
        </div>

        {overrideLtv && (
          <div className="mt-3">
            <label className="text-sm text-gray-600">
              Override reason (required if any overrides are used)
            </label>
            <textarea
              rows={2}
              className="w-full rounded-xl border px-3 py-2 text-sm"
              value={overrideReason}
              onChange={(e) => setOverrideReason(e.target.value)}
            />
          </div>
        )}

        <div className="mt-4 flex gap-3 items-center">
          <button
            className="px-4 py-2 rounded-xl bg-gray-800 text-white text-sm hover:bg-gray-900"
            onClick={saveDraft}
          >
            Save Changes
          </button>
          {loan && <span className="text-xs text-gray-500">Version: {loan.version}</span>}
        </div>
        </Section>
      )}

      {loan && assignedArtworks.length > 0 && (
      <Section title="4. Download Documents">
        <div className="grid grid-cols-1 gap-3">
          <p className="text-sm text-gray-600">Generate PDF documents for this draft loan</p>

          <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
            <button
              className="px-4 py-2 rounded-xl bg-green-600 text-white text-sm hover:bg-green-700 font-semibold"
              onClick={downloadProceedsSchedule}
            >
              Proceeds Schedule
            </button>
            <button
              className="px-4 py-2 rounded-xl bg-slate-600 text-white text-sm hover:bg-slate-700"
              onClick={downloadArtworkValuation}
            >
              Artwork Valuation
            </button>
            <button
              className="px-4 py-2 rounded-xl bg-slate-600 text-white text-sm hover:bg-slate-700"
              onClick={downloadLoanTerms}
            >
              Loan Terms
            </button>
            <button
              className="px-4 py-2 rounded-xl bg-slate-600 text-white text-sm hover:bg-slate-700"
              onClick={downloadFundingStatement}
            >
              Funding Statement
            </button>
            <button
              className="px-4 py-2 rounded-xl bg-slate-700 text-white text-sm hover:bg-slate-800 font-semibold"
              onClick={downloadCompletePackage}
            >
              Complete Package
            </button>
          </div>
          <div className="mt-4 pt-4 border-t border-gray-200">
            <p className="text-sm text-gray-600 mb-2 font-semibold">Borrower Documents</p>
            <div className="flex gap-3">
              <button
                className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-sm hover:bg-emerald-700"
                onClick={downloadBorrowerIncomeStatement}
              >
                Borrower Income Statement
              </button>
              <button
                className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-sm hover:bg-emerald-700"
                onClick={downloadBorrowerBalanceSheet}
              >
                Borrower Balance Sheet
              </button>
            </div>
          </div>
          <div className="mt-4 pt-4 border-t border-gray-200">
            <p className="text-sm text-gray-600 mb-2 font-semibold">Lender-Only Documents (Not for Borrower)</p>
            <button
              className="px-4 py-2 rounded-xl bg-blue-600 text-white text-sm hover:bg-blue-700"
              onClick={downloadLenderIncomeStatement}
            >
              Lender Income Statement
            </button>
          </div>
        </div>
      </Section>
      )}

      {loan && assignedArtworks.length > 0 && (
      <Section title="5. Deploy & Fund Loan">
        <div className="grid grid-cols-1 gap-4">
          <p className="text-sm text-gray-600">
            Deploy this loan to a facility. This will automatically fund the loan and record all transactions.
          </p>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="text-sm text-gray-600 font-semibold">Deployment Date *</label>
              <input
                type="date"
                className="w-full rounded-xl border px-3 py-2 text-sm mt-1"
                value={deploymentDate}
                onChange={(e) => setDeploymentDate(e.target.value)}
                required
              />
              <p className="text-xs text-gray-500 mt-1">
                This will be used as the loan start date and for all initial transactions
              </p>
            </div>

            <div>
              <label className="text-sm text-gray-600 font-semibold">Facility *</label>
              <select
                className="w-full rounded-xl border px-3 py-2 text-sm mt-1"
                value={deployFacilityId}
                onChange={(e) => setDeployFacilityId(e.target.value)}
              >
                <option value="">Select facility...</option>
                {facilities.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name} ({f.lender_name})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="bg-blue-50 border border-blue-200 rounded-xl p-4">
            <h4 className="text-sm font-semibold text-blue-900 mb-2">Funding Summary</h4>
            <div className="text-sm space-y-1 text-blue-900">
              <div className="flex justify-between">
                <span>Principal:</span>
                <span className="font-mono">{usdStr(principalCents)}</span>
              </div>
              <div className="flex justify-between text-red-700">
                <span>Less: Origination Fee:</span>
                <span className="font-mono">({usdStr(originationFeeCents)})</span>
              </div>
              <div className="flex justify-between text-red-700">
                <span>Less: Prepaid Interest:</span>
                <span className="font-mono">({usdStr(prepaidInterestCents)})</span>
              </div>
              <div className="flex justify-between text-red-700">
                <span>Less: Prepaid Fees:</span>
                <span className="font-mono">({usdStr(prepaidFeesCents)})</span>
              </div>
              <div className="flex justify-between font-bold pt-2 border-t border-blue-300 text-green-700">
                <span>Net to Borrower:</span>
                <span className="font-mono">{usdStr(netFundingCents)}</span>
              </div>
            </div>
          </div>

          <button
            className="px-6 py-3 rounded-xl bg-blue-700 text-white hover:bg-blue-800 font-semibold disabled:bg-gray-400 disabled:cursor-not-allowed"
            onClick={deploy}
            disabled={!loan || !deployFacilityId || loan.status === 'active'}
          >
            {loan?.status === 'active' ? '✓ Loan Already Deployed' : 'Deploy & Fund Loan'}
          </button>

          {loan?.status === 'active' && (
            <div className="bg-green-50 border border-green-200 rounded-xl p-3">
              <p className="text-sm text-green-800 font-semibold">✓ Loan is active and funded</p>
              <p className="text-xs text-green-700 mt-1">Start Date: {loan.start_date}</p>
            </div>
          )}
        </div>
      </Section>
      )}
    </div>
  );
}
