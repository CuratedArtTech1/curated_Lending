import React, { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { Section, Label, Input } from "./UI";
import { calculateFinancials } from "../lib/financials";
import { exportPDF, exportExcel } from "../utils/export";

export default function LoanFinancials({
  loanId,
  onBack,
}: {
  loanId: string;
  onBack: () => void;
}) {
  const [loan, setLoan] = useState<any>(null);
  const [manualFees, setManualFees] = useState({
    drawFee: "",
    renewalFee: "",
    exitFee: "",
  });

  useEffect(() => {
    async function loadLoan() {
      const { data } = await supabase
        .from("loans")
        .select("*")
        .eq("id", loanId)
        .single();
      setLoan(data);
    }
    loadLoan();
  }, [loanId]);

  if (!loan) return <p>Loading Loan...</p>;

  const financials = calculateFinancials(loan, manualFees);

  return (
    <div className="p-8 bg-gray-50 min-h-screen">
      <button
        onClick={onBack}
        className="text-sm text-gray-600 hover:text-gray-900 mb-6"
      >
        ← Back
      </button>

      <h1 className="text-2xl font-bold mb-6">Loan Financials</h1>

      <Section title="Manual Fee Inputs">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <Label>Draw Fee</Label>
            <Input
              value={manualFees.drawFee}
              onChange={(e) =>
                setManualFees({ ...manualFees, drawFee: e.target.value })
              }
            />
          </div>

          <div>
            <Label>Renewal Fee</Label>
            <Input
              value={manualFees.renewalFee}
              onChange={(e) =>
                setManualFees({ ...manualFees, renewalFee: e.target.value })
              }
            />
          </div>

          <div>
            <Label>Exit Fee</Label>
            <Input
              value={manualFees.exitFee}
              onChange={(e) =>
                setManualFees({ ...manualFees, exitFee: e.target.value })
              }
            />
          </div>
        </div>
      </Section>

      <Section title="Financial Summary">
        <pre className="bg-gray-100 p-4 rounded-xl text-sm">
{JSON.stringify(financials, null, 2)}
        </pre>
      </Section>

      <div className="flex gap-3">
        <button
          onClick={() => exportPDF(financials, loan)}
          className="px-4 py-2 bg-black text-white rounded-lg"
        >
          Export PDF
        </button>

        <button
          onClick={() => exportExcel(financials, loan)}
          className="px-4 py-2 bg-gray-800 text-white rounded-lg"
        >
          Export Excel
        </button>
      </div>
    </div>
  );
}
