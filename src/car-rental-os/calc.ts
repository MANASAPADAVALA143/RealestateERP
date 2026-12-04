import type {
  CarRentalStoreSnapshot,
  CurrencyCode,
  DashboardKpis,
  OwnerRentAgreement,
  OwnerSettlement,
  Vehicle,
  VehicleExpense,
  VehicleIncomeEntry,
  VehicleOwner,
  VehicleProfitabilityRow,
} from "./types";

/** Inclusive calendar months coverage for owner agreements (M1). */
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
    const active = agreements.find((a) => a.vehicleId === v.id && agreementCoversPeriod(a, period));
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

/** Company-owned contribution: rental revenue − operating expenses (excludes legacy owner rent). */
export function companyContributionForPeriod(
  vehicles: Vehicle[],
  income: VehicleIncomeEntry[],
  expenses: VehicleExpense[],
  period: string,
  currency: CurrencyCode = "INR",
): { revenue: number; expenses: number; contribution: number } {
  const ids = new Set(
    vehicles.filter((v) => v.ownershipType === "CompanyOwned" && v.currency === currency).map((v) => v.id),
  );
  const revenue = roundMoney(
    income.filter((i) => ids.has(i.vehicleId) && i.period === period && i.currency === currency).reduce((s, i) => s + i.amount, 0),
  );
  const opex = roundMoney(
    expenses
      .filter((e) => ids.has(e.vehicleId) && e.incurredOn.startsWith(period) && e.currency === currency)
      .reduce((s, e) => s + e.amount, 0),
  );
  return { revenue, expenses: opex, contribution: roundMoney(revenue - opex) };
}

/** Prefer the latest income period in the snapshot so demo KPIs stay populated even when wall-clock month differs. */
export function resolveDemoPeriod(snap: CarRentalStoreSnapshot, fallback = currentPeriod()): string {
  const periods = snap.income.map((i) => i.period).sort();
  return periods.length ? periods[periods.length - 1]! : fallback;
}

export function computeDashboardKpis(snap: CarRentalStoreSnapshot, period?: string): DashboardKpis {
  const resolvedPeriod = period ?? resolveDemoPeriod(snap);
  // Prefer INR company fleet for primary KPIs when mixed markets exist
  const companyFleet = snap.vehicles.filter((v) => v.ownershipType === "CompanyOwned");
  const inrFleet = companyFleet.filter((v) => v.currency === "INR");
  const primaryFleet = inrFleet.length ? inrFleet : companyFleet.length ? companyFleet : snap.vehicles;
  const primaryIds = new Set(primaryFleet.map((v) => v.id));
  const primaryCurrency: CurrencyCode = primaryFleet[0]?.currency ?? "INR";

  const monthlyRevenue = roundMoney(
    snap.income
      .filter((i) => primaryIds.has(i.vehicleId) && i.period === resolvedPeriod && i.currency === primaryCurrency)
      .reduce((s, i) => s + i.amount, 0),
  );
  const operatingExpenses = roundMoney(
    snap.expenses
      .filter((e) => primaryIds.has(e.vehicleId) && e.incurredOn.startsWith(resolvedPeriod) && e.currency === primaryCurrency)
      .reduce((s, e) => s + e.amount, 0),
  );
  const rentals = snap.activeRentals ?? [];
  const receivables = snap.receivables ?? [];
  const deposits = snap.depositsHeld ?? [];

  return {
    period: resolvedPeriod,
    totalVehicles: primaryFleet.length,
    available: primaryFleet.filter((v) => v.status === "Available").length,
    rented: primaryFleet.filter((v) => v.status === "OnRent").length,
    maintenance: primaryFleet.filter((v) => v.status === "Maintenance").length,
    reserved: primaryFleet.filter((v) => v.status === "Reserved").length,
    inactive: primaryFleet.filter((v) => v.status === "Inactive").length,
    activeRentals: rentals.filter((r) => r.status === "Active" && primaryIds.has(r.vehicleId)).length,
    pendingAgreements: rentals.filter((r) => r.status === "PendingAgreement" && primaryIds.has(r.vehicleId)).length,
    monthlyRevenue,
    receivablesOpen: roundMoney(
      receivables.filter((r) => primaryIds.has(r.vehicleId) && r.currency === primaryCurrency).reduce((s, r) => s + r.amount, 0),
    ),
    receivablesOverdue: roundMoney(
      receivables
        .filter((r) => r.status === "Overdue" && primaryIds.has(r.vehicleId) && r.currency === primaryCurrency)
        .reduce((s, r) => s + r.amount, 0),
    ),
    depositsHeld: roundMoney(
      deposits.filter((d) => primaryIds.has(d.vehicleId) && d.currency === primaryCurrency).reduce((s, d) => s + d.amount, 0),
    ),
    operatingExpenses,
    estimatedContribution: roundMoney(monthlyRevenue - operatingExpenses),
    currency: primaryCurrency,
  };
}

export function monthlyRevenueTrend(
  income: VehicleIncomeEntry[],
  vehicleIds: Set<string>,
  currency: CurrencyCode,
  months = 6,
  endPeriod = currentPeriod(),
): { period: string; revenue: number }[] {
  const [ey, em] = endPeriod.split("-").map(Number);
  const out: { period: string; revenue: number }[] = [];
  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(ey, em - 1 - i, 1));
    const period = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
    const revenue = roundMoney(
      income
        .filter((row) => vehicleIds.has(row.vehicleId) && row.period === period && row.currency === currency)
        .reduce((s, row) => s + row.amount, 0),
    );
    out.push({ period, revenue });
  }
  return out;
}

export function expenseBreakdownByCategory(
  expenses: VehicleExpense[],
  vehicleIds: Set<string>,
  period: string,
  currency: CurrencyCode,
): { category: string; amount: number }[] {
  const map = new Map<string, number>();
  for (const e of expenses) {
    if (!vehicleIds.has(e.vehicleId) || !e.incurredOn.startsWith(period) || e.currency !== currency) continue;
    map.set(e.category, roundMoney((map.get(e.category) ?? 0) + e.amount));
  }
  return [...map.entries()]
    .map(([category, amount]) => ({ category, amount }))
    .sort((a, b) => b.amount - a.amount);
}

export function fleetUtilisation(vehicles: Vehicle[]): { status: string; count: number }[] {
  const order = ["Available", "OnRent", "Reserved", "Maintenance", "Inactive"];
  const map = new Map<string, number>();
  for (const v of vehicles) map.set(v.status, (map.get(v.status) ?? 0) + 1);
  return order.filter((s) => map.has(s)).map((status) => ({ status, count: map.get(status)! }));
}

export function sumSettlementsPayable(settlements: OwnerSettlement[]): number {
  return roundMoney(
    settlements.filter((s) => s.status === "Payable" || s.status === "Draft").reduce((s, row) => s + row.netPayable, 0),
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
