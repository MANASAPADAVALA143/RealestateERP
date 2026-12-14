/**
 * FND-01 — Workspace-safe Fin / Bud / Ops service factories.
 * Alternates two workspaces on a shared adapter and proves isolation.
 */
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { MemoryAdapter } from "../src/integrations/service/storage.ts";
import {
  getFinService,
  clearFinServiceCache,
} from "../src/fin/finService.ts";
import {
  getBudService,
  clearBudServiceCache,
} from "../src/bud/budService.ts";
import {
  getOpsService,
  clearOpsServiceCache,
} from "../src/ops/opsService.ts";

const WS_A = "workspace-alpha";
const WS_B = "workspace-beta";

beforeEach(() => {
  clearFinServiceCache();
  clearBudServiceCache();
  clearOpsServiceCache();
});

test("FND-01: getFinService returns distinct instances per workspace", () => {
  const db = new MemoryAdapter();
  const a = getFinService(db, WS_A);
  const a2 = getFinService(db, WS_A);
  const b = getFinService(db, WS_B);
  assert.equal(a, a2);
  assert.notEqual(a, b);
});

test("FND-01: Fin sticky bug is fixed — A then B keeps separate CoA lists", async () => {
  const db = new MemoryAdapter();

  // First call binds WS_A (would stick forever under the old singleton).
  const finA = getFinService(db, WS_A);
  await finA.upsertAccount({
    code: "1000",
    name: "Cash A",
    type: "Asset",
    subType: "Current Asset",
    nature: "Debit",
    isControl: false,
    isActive: true,
    openingBalance: 0,
  });

  const finB = getFinService(db, WS_B);
  await finB.upsertAccount({
    code: "1000",
    name: "Cash B",
    type: "Asset",
    subType: "Current Asset",
    nature: "Debit",
    isControl: false,
    isActive: true,
    openingBalance: 0,
  });

  const listA = await getFinService(db, WS_A).listAccounts();
  const listB = await getFinService(db, WS_B).listAccounts();

  assert.equal(listA.length, 1);
  assert.equal(listB.length, 1);
  assert.equal(listA[0].name, "Cash A");
  assert.equal(listB[0].name, "Cash B");
  assert.equal(listA[0].workspaceId, WS_A);
  assert.equal(listB[0].workspaceId, WS_B);
  assert.ok(!listA.some((row) => row.workspaceId === WS_B));
  assert.ok(!listB.some((row) => row.workspaceId === WS_A));
});

test("FND-01: Fin WS_A cannot see accounts created only in WS_B", async () => {
  const db = new MemoryAdapter();
  await getFinService(db, WS_B).upsertAccount({
    code: "2100",
    name: "AP Beta Only",
    type: "Liability",
    subType: "Current Liability",
    nature: "Credit",
    isControl: false,
    isActive: true,
    openingBalance: 0,
  });

  const fromA = await getFinService(db, WS_A).listAccounts();
  assert.equal(fromA.length, 0);
});

test("FND-01: Bud entities isolated across workspaces after alternating getBudService", async () => {
  const db = new MemoryAdapter();

  const budA = getBudService(db, WS_A);
  await budA.upsertEntity({
    id: "ENT-A",
    code: "ENT-A",
    name: "Entity Alpha",
    type: "Private Limited",
    currency: "INR",
    country: "India",
    fiscalYearStartMonth: 4,
    isHoldingCompany: false,
    status: "Active",
  });

  // Re-fetch via factory after WS_B to prove no sticky A instance.
  const budB = getBudService(db, WS_B);
  await budB.upsertEntity({
    id: "ENT-B",
    code: "ENT-B",
    name: "Entity Beta",
    type: "Private Limited",
    currency: "INR",
    country: "India",
    fiscalYearStartMonth: 4,
    isHoldingCompany: false,
    status: "Active",
  });

  const entsA = await getBudService(db, WS_A).listEntities();
  const entsB = await getBudService(db, WS_B).listEntities();

  assert.ok(entsA.some((e) => e.code === "ENT-A"));
  assert.ok(entsB.some((e) => e.code === "ENT-B"));
  assert.ok(!entsA.some((e) => e.code === "ENT-B"));
  assert.ok(!entsB.some((e) => e.code === "ENT-A"));
});

test("FND-01: Ops vendors isolated; A cannot list B vendors", async () => {
  const db = new MemoryAdapter();

  await getOpsService(db, WS_A).createVendor({
    companyName: "Vendor Alpha",
    categories: ["HVAC"],
    status: "Active",
    contactPerson: "",
    email: "",
    phone: "",
    address: "",
    country: "India",
    paymentTermsDays: 30,
  });

  await getOpsService(db, WS_B).createVendor({
    companyName: "Vendor Beta",
    categories: ["Plumbing"],
    status: "Active",
    contactPerson: "",
    email: "",
    phone: "",
    address: "",
    country: "India",
    paymentTermsDays: 30,
  });

  const vendorsA = await getOpsService(db, WS_A).listVendors();
  const vendorsB = await getOpsService(db, WS_B).listVendors();

  assert.equal(vendorsA.length, 1);
  assert.equal(vendorsB.length, 1);
  assert.equal(vendorsA[0].companyName, "Vendor Alpha");
  assert.equal(vendorsB[0].companyName, "Vendor Beta");
  assert.equal(vendorsA[0].workspaceId, WS_A);
  assert.equal(vendorsB[0].workspaceId, WS_B);
});

test("FND-01: empty workspaceId is rejected", () => {
  const db = new MemoryAdapter();
  assert.throws(() => getFinService(db, ""), /workspaceId is required/);
  assert.throws(() => getBudService(db, "   "), /workspaceId is required/);
  assert.throws(() => getOpsService(db, ""), /workspaceId is required/);
});

test("FND-01: different MemoryAdapters do not share cached service for same workspace id", async () => {
  const db1 = new MemoryAdapter();
  const db2 = new MemoryAdapter();
  await getFinService(db1, WS_A).upsertAccount({
    code: "1000",
    name: "Only DB1",
    type: "Asset",
    subType: "Current Asset",
    nature: "Debit",
    isControl: false,
    isActive: true,
    openingBalance: 0,
  });
  const fromDb2 = await getFinService(db2, WS_A).listAccounts();
  assert.equal(fromDb2.length, 0);
});
