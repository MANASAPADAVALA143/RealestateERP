import { test } from "node:test";
import assert from "node:assert/strict";
import {
  agreementCoversPeriod,
  buildSettlementDraft,
  computeFixedOwnerPayable,
  vehicleProfitabilityForPeriod,
} from "../src/car-rental-os/calc.ts";
import { createSeedSnapshot } from "../src/car-rental-os/data.ts";
import type { OwnerRentAgreement } from "../src/car-rental-os/types.ts";

test("fixed owner payable equals monthly rent with no revenue share", () => {
  const agr: OwnerRentAgreement = {
    id: "a1",
    workspaceId: "ws",
    code: "ORA-1",
    ownerId: "o1",
    vehicleId: "v1",
    market: "india",
    currency: "INR",
    monthlyRentFixed: 28000,
    startDate: "2026-01-01",
    endDate: null,
    paymentDayOfMonth: 5,
    status: "Active",
    notes: "",
    createdAt: "2026-01-01T00:00:00.000Z",
  };
  const calc = computeFixedOwnerPayable(agr, "2026-03", 0);
  assert.ok(calc);
  assert.equal(calc.fixedRentAmount, 28000);
  assert.equal(calc.netPayable, 28000);
  assert.equal(calc.deductions, 0);
});

test("fixed owner payable applies deductions without revenue share", () => {
  const agr: OwnerRentAgreement = {
    id: "a1",
    workspaceId: "ws",
    code: "ORA-1",
    ownerId: "o1",
    vehicleId: "v1",
    market: "india",
    currency: "INR",
    monthlyRentFixed: 18500,
    startDate: "2026-02-01",
    endDate: null,
    paymentDayOfMonth: 5,
    status: "Active",
    notes: "",
    createdAt: "2026-01-01T00:00:00.000Z",
  };
  const calc = computeFixedOwnerPayable(agr, "2026-03", 1500);
  assert.ok(calc);
  assert.equal(calc.netPayable, 17000);
});

test("agreement outside period is not payable", () => {
  const agr: OwnerRentAgreement = {
    id: "a1",
    workspaceId: "ws",
    code: "ORA-1",
    ownerId: "o1",
    vehicleId: "v1",
    market: "india",
    currency: "INR",
    monthlyRentFixed: 10000,
    startDate: "2026-06-01",
    endDate: null,
    paymentDayOfMonth: 1,
    status: "Active",
    notes: "",
    createdAt: "2026-01-01T00:00:00.000Z",
  };
  assert.equal(agreementCoversPeriod(agr, "2026-03"), false);
  assert.equal(computeFixedOwnerPayable(agr, "2026-03"), null);
});

test("settlement draft carries fixed rent only", () => {
  const seed = createSeedSnapshot("ws-test");
  const agr = seed.agreements[0];
  const draft = buildSettlementDraft("ws-test", agr, "2026-03");
  assert.ok(draft);
  assert.equal(draft.fixedRentAmount, agr.monthlyRentFixed);
  assert.equal(draft.netPayable, agr.monthlyRentFixed);
  assert.match(draft.notes, /no revenue share/i);
});

test("vehicle profitability = income - owner rent - expenses", () => {
  const seed = createSeedSnapshot("ws-test");
  const rows = vehicleProfitabilityForPeriod(
    seed.vehicles,
    seed.owners,
    seed.agreements,
    seed.income,
    seed.expenses,
    "2026-03",
  );
  const v1 = rows.find((r) => r.vehicleId === "veh-001");
  assert.ok(v1);
  // income 45000 - rent 28000 - expenses 4500+3200 = 9300
  assert.equal(v1.income, 45000);
  assert.equal(v1.ownerRent, 28000);
  assert.equal(v1.expenses, 7700);
  assert.equal(v1.profit, 9300);
});

test("company-owned vehicle has zero owner rent", () => {
  const seed = createSeedSnapshot("ws-test");
  const rows = vehicleProfitabilityForPeriod(
    seed.vehicles,
    seed.owners,
    seed.agreements,
    seed.income,
    seed.expenses,
    "2026-03",
  );
  const company = rows.find((r) => r.vehicleId === "veh-004");
  assert.ok(company);
  assert.equal(company.ownerRent, 0);
  assert.equal(company.ownerName, "Company-owned");
});

test("seed workspace isolation key is meridian-ventures by default", () => {
  const seed = createSeedSnapshot();
  assert.equal(seed.workspaceId, "meridian-ventures");
  assert.ok(seed.owners.every((o) => o.workspaceId === "meridian-ventures"));
  assert.ok(seed.vehicles.every((v) => v.workspaceId === "meridian-ventures"));
});
