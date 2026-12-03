import type {
  OwnerRentAgreement,
  OwnerSettlement,
  VehicleExpense,
  VehicleIncomeEntry,
  VehicleProfitabilityRow,
  Vehicle,
  VehicleOwner,
  CurrencyCode,
} from "./types";

/** Inclusive calendar months between YYYY-MM-DD start and optional end (or through period). */
export function agreementCoversPeriod(agreement: OwnerRentAgreement, period: string): boolean {
  if (agreement.status !== "Active" && agreement.status !== "Expired") return false;
  const [y, m] = period.split("-").map(Number);
  if (!y || !m) return false;
  const periodStart = new Date(Date.UTC(y, m - 1, 1));
  const periodEnd = new Date(Date.UTC(y, m, 0));
  const start = new Date(`${agreement.startDate}T00:00:00Z`);
  const end = agreement.endDate ? new Date(`${agreement.endDate}T00:00:00Z`) : null;
  if (start > periodEnd) return false;
  if (end && end < periodStart) return false;
  return true;
}

export function computeFixedOwnerPayable(
  agreement: OwnerRentAgreement,
  period: string,
  deductions = 0,
): { fixedRentAmount: number; deductions: number; netPayable: number } | null {
  if (!agreementCoversPeriod(agreement, period)) return null;
  const fixedRentAmount = roundMoney(agreement.monthlyRentFixed);
  const ded = Math.max(0, roundMoney(deductions));
  const netPayable = roundMoney(Math.max(0, fixedRentAmount - ded));
  return { fixedRentAmount, deductions: ded, netPayable };
}

export function buildSettlementDraft(
  workspaceId: string,
  agreement: OwnerRentAgreement,
  period: string,
  deductions = 0,
  nowIso = new Date().toISOString(),
): Omit<OwnerSettlement, "id"> | null {
  const calc = computeFixedOwnerPayable(agreement, period, deductions);
  if (!calc) return null;
  return {
    workspaceId,
    agreementId: agreement.id,
    ownerId: agreement.ownerId,
    vehicleId: agreement.vehicleId,
    period,
    currency: agreement.currency,
    fixedRentAmount: calc.fixedRentAmount,
    deductions: calc.deductions,
    netPayable: calc.netPayable,
    status: "Payable",
    paidOn: null,
    notes: "Fixed monthly owner rent (no revenue share)",
    createdAt: nowIso,
  };
}

export function vehicleProfitabilityForPeriod(
  vehicles: Vehicle[],
  owners: VehicleOwner[],
  agreements: OwnerRentAgreement[],
  income: VehicleIncomeEntry[],
  expenses: VehicleExpense[],
  period: string,
): VehicleProfitabilityRow[] {
  const ownerById = new Map(owners.map((o) => [o.id, o]));
  return vehicles.map((v) => {
    const incomeAmt = roundMoney(
      income.filter((i) => i.vehicleId === v.id && i.period === period).reduce((s, i) => s + i.amount, 0),
    );
    const expenseAmt = roundMoney(
      expenses
        .filter((e) => e.vehicleId === v.id && e.incurredOn.startsWith(period))
        .reduce((s, e) => s + e.amount, 0),
    );
    const active = agreements.find(
      (a) => a.vehicleId === v.id && agreementCoversPeriod(a, period),
    );
    const ownerRent = active ? roundMoney(active.monthlyRentFixed) : 0;
    const ownerName =
      (v.ownerId && ownerById.get(v.ownerId)?.name) ||
      (v.ownershipType === "CompanyOwned" ? "Company-owned" : "—");
    const currency: CurrencyCode = active?.currency ?? v.currency;
    return {
      vehicleId: v.id,
      vehicleCode: v.code,
      registrationNumber: v.registrationNumber,
      ownerName,
      period,
      income: incomeAmt,
      ownerRent,
      expenses: expenseAmt,
      profit: roundMoney(incomeAmt - ownerRent - expenseAmt),
      currency,
    };
  });
}

export function sumSettlementsPayable(settlements: OwnerSettlement[]): number {
  return roundMoney(
    settlements
      .filter((s) => s.status === "Payable" || s.status === "Draft")
      .reduce((s, row) => s + row.netPayable, 0),
  );
}

export function formatMoney(amount: number, currency: CurrencyCode): string {
  try {
    return new Intl.NumberFormat(currency === "AED" ? "en-AE" : "en-IN", {
      style: "currency",
      currency,
      maximumFractionDigits: 0,
    }).format(amount);
  } catch {
    return `${currency} ${amount.toLocaleString()}`;
  }
}

export function roundMoney(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function currentPeriod(d = new Date()): string {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}
