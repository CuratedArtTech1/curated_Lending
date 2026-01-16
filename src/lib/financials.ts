export function calculateFinancials(loan: any, manualFees: any) {
  // Use cents-based fields, fallback to legacy fields
  const principalCents = loan.principal_cents || loan.principal_override_cents || (loan.principal ? loan.principal * 100 : 0);
  const principal = principalCents / 100;

  // Use basis points, fallback to legacy fields
  const interestRateBps = loan.interest_rate_bps || loan.interest_rate_override_bps || (loan.fixed_apr ? loan.fixed_apr * 100 : 0);
  const interestRate = interestRateBps / 100;

  // Prime rate from loan (use override if set)
  const primeRateBps = loan.prime_rate_override_bps || loan.prime_rate_bps || 0;
  const primeRate = primeRateBps / 100;

  // Minimum rate is prime + 4% (400 bps)
  const minimumRate = primeRate + 4;
  const excessRate = Math.max(interestRate - minimumRate, 0);

  // Monthly interest calculations
  const minimumInterest = (principal * (minimumRate / 100)) / 12;
  const excessInterest = (principal * (excessRate / 100)) / 12;

  // CCG shares
  const ccgMinShare = minimumInterest * 0.10;
  const ccgExcessShare = excessInterest * 0.50;

  // Origination fee calculations
  const origFeeBps = loan.origination_fee_bps || loan.origination_fee_override_bps || 0;
  const origPct = origFeeBps / 10000; // Convert bps to decimal
  const firstPoint = Math.min(origPct, 0.01); // First 1%
  const abovePoint = Math.max(origPct - 0.01, 0); // Above 1%

  // CCG gets 50% of first point, 75% of remainder
  const ccgOrigination =
    principal * firstPoint * 0.5 +
    principal * abovePoint * 0.75;

  return {
    principal,
    interestRate,
    minimumRate,
    excessRate,
    minimumInterest,
    excessInterest,
    ccgMinShare,
    ccgExcessShare,
    ccgOrigination,
    manualFees,
    totalCCG:
      ccgMinShare +
      ccgExcessShare +
      ccgOrigination +
      Number(manualFees.drawFee || 0) +
      Number(manualFees.renewalFee || 0) +
      Number(manualFees.exitFee || 0),
  };
}
