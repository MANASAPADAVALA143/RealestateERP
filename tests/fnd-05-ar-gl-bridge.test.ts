/**
 * FND-05 — Gated AR→GL bridge acceptance (AC-01…AC-17).
 */
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { ArService } from "../src/ar/service/arService.ts";
import { BridgeService } from "../src/bridge/bridgeService.ts";
import { BudService, clearBudServiceCache } from "../src/bud/budService.ts";
import {
  clearEntityAliasServiceCache,
  getEntityAliasService,
} from "../src/bud/entityAliasService.ts";
import { FinService, clearFinServiceCache } from "../src/fin/finService.ts";
import { IntegrationService } from "../src/integrations/service/service.ts";
import { MemoryAdapter, type StorageAdapter } from "../src/integrations/service/storage.ts";
import type { Journal as ArJournal } from "../src/ar/engine/types.ts";

const WS = "workspace-bridge";
const WS_B = "workspace-bridge-b";
const HUMAN = { kind: "human" as const, name: "controller" };

async function seedBud(db: MemoryAdapter, ws: string) {
  const bud = new BudService(db, ws);
  await bud.upsertEntity({
    id: "MHLP",
    code: "MHLP",
    name: "Meridian Holdings LP",
    type: "Partnership",
    currency: "USD",
    country: "United States",
    fiscalYearStartMonth: 1,
    isHoldingCompany: true,
    status: "Active",
  });
  await bud.upsertEntity({
    id: "GNV-RE",
    code: "GNV-RE",
    name: "Gnanova Real Estate Pvt Ltd",
    type: "Private Limited",
    currency: "INR",
    country: "India",
    fiscalYearStartMonth: 4,
    isHoldingCompany: false,
    status: "Active",
  });
}

async function seedFin(db: MemoryAdapter, ws: string, periodStatus: "Open" | "Closed" | "Locked" = "Open") {
  const fin = new FinService(db, ws);
  const accounts: Array<{ code: string; name: string; type: "Asset" | "Liability" | "Revenue" | "Expense"; isControl?: boolean }> = [
    { code: "1101", name: "Tenant receivables", type: "Asset" },
    { code: "1001", name: "Operating bank", type: "Asset" },
    { code: "2100", name: "Security deposits held", type: "Liability" },
    { code: "4000", name: "Rental income", type: "Revenue" },
    { code: "1200", name: "Prepaid Expenses", type: "Asset" },
    { code: "1100", name: "Accounts Receivable", type: "Asset", isControl: true },
  ];
  for (const a of accounts) {
    await fin.upsertAccount({
      code: a.code,
      name: a.name,
      type: a.type,
      subType: a.type === "Asset" ? "Current Asset" : a.type === "Liability" ? "Current Liability" : a.type === "Revenue" ? "Operating Revenue" : "Operating Expense",
      nature: a.type === "Asset" || a.type === "Expense" ? "Debit" : "Credit",
      isControl: !!a.isControl,
      isActive: true,
      openingBalance: 0,
    });
  }
  await fin.createPeriod({
    name: "Oct 2026",
    startDate: "2026-10-01",
    endDate: "2026-10-31",
    fiscalYear: 2026,
    status: periodStatus,
  });
  return fin;
}

async function postArInvoice(db: MemoryAdapter, ws: string, entityId = "MHLP") {
  const ar = new ArService(new IntegrationService(db));
  const tenant = await ar.saveTenant({
    workspaceId: ws,
    code: "T-BR-1",
    name: "Bridge Tenant",
    entityId,
    propertyId: "MER-1790",
    propertyName: "1790 Meridian Blvd",
    building: "A",
    unit: "1",
    contactName: "",
    email: "",
    phone: "",
    billingFrequency: "monthly",
    paymentTermsDays: 5,
    currency: "USD",
    collectionOwner: "CFO",
    status: "Active",
  });
  const invoice = await ar.createManualInvoice(ws, {
    tenantId: tenant.id,
    invoiceDate: "2026-10-05",
    dueDate: "2026-10-10",
    lines: [{ chargeType: "base_rent", description: "Rent", amount: 1000 }],
  });
  await ar.approveInvoice(invoice.id);
  const posted = await ar.postInvoice(invoice.id);
  const journal = await db.get<ArJournal>("ar_journals", posted.journalId!);
  assert.ok(journal);
  return { ar, invoice: posted, journal: journal! };
}

async function readyBridge(db: MemoryAdapter, ws = WS) {
  await seedBud(db, ws);
  await seedFin(db, ws);
  const posted = await postArInvoice(db, ws);
  const bridge = new BridgeService(db, db, ws);
  await bridge.setEnabled(true, "controller");
  await bridge.setEntityMode("MHLP", "ops-ledger", "controller");
  await bridge.upsertMap("receivables", "1101", "controller");
  await bridge.upsertMap("base_rent", "4000", "controller");
  return { bridge, ...posted };
}

beforeEach(() => {
  clearBudServiceCache();
  clearEntityAliasServiceCache();
  clearFinServiceCache();
});

test("AC-01: bridge defaults off and refuses post", async () => {
  const db = new MemoryAdapter();
  await seedBud(db, WS);
  await seedFin(db, WS);
  const { journal } = await postArInvoice(db, WS);
  const bridge = new BridgeService(db, db, WS);
  assert.equal((await bridge.settings()).enabled, false);
  await assert.rejects(() => bridge.approveAndPost(journal.id, HUMAN), /bridge is off/i);
  const fin = await new FinService(db, WS).listJournals();
  assert.equal(fin.length, 0);
});

test("AC-02: entity mode defaults to import-ledger", async () => {
  const db = new MemoryAdapter();
  await seedBud(db, WS);
  const bridge = new BridgeService(db, db, WS);
  assert.equal(await bridge.modeFor("MHLP"), "import-ledger");
});

test("AC-03: agent cannot approve or post", async () => {
  const db = new MemoryAdapter();
  const { bridge, journal } = await readyBridge(db);
  await assert.rejects(
    () => bridge.approveAndPost(journal.id, { kind: "agent", name: "bot" }),
    /human-only/i,
  );
});

test("AC-04 / AC-13 / AC-14: post is idempotent and does not rewrite AR", async () => {
  const db = new MemoryAdapter();
  const { bridge, journal } = await readyBridge(db);
  const before = structuredClone(journal);
  const link1 = await bridge.approveAndPost(journal.id, HUMAN);
  const link2 = await bridge.approveAndPost(journal.id, HUMAN);
  assert.equal(link1.status, "posted");
  assert.equal(link1.finJournalId, link2.finJournalId);
  assert.ok(link1.lineHash);
  assert.equal(link1.approvedBy, "controller");
  assert.ok(link1.postedAt);
  const fins = await new FinService(db, WS).listJournals();
  assert.equal(fins.filter((j) => j.status === "Posted").length, 1);
  assert.equal(fins[0].entityId, "MHLP");
  const after = await db.get<ArJournal>("ar_journals", journal.id);
  assert.equal(after?.entityId, before.entityId);
  assert.deepEqual(after?.lines, before.lines);
});

test("AC-05: AR 1200 does not post to Fin 1200 by code equality", async () => {
  const db = new MemoryAdapter();
  const { bridge, journal } = await readyBridge(db);
  assert.equal(journal.lines.some((l) => l.account === "1200"), true);
  const preview = await bridge.dryRun(journal.id);
  assert.equal(preview.balanced, true);
  assert.ok(preview.lines.every((l) => l.finAccountCode !== "1200"));
  assert.ok(preview.lines.some((l) => l.arAccountCode === "1200" && l.finAccountCode === "1101"));
});

test("AC-06 / AC-07: unmapped key refuses dry-run; dry-run writes no Fin journal", async () => {
  const db = new MemoryAdapter();
  await seedBud(db, WS);
  await seedFin(db, WS);
  const { journal } = await postArInvoice(db, WS);
  const bridge = new BridgeService(db, db, WS);
  await bridge.setEnabled(true, "controller");
  await bridge.setEntityMode("MHLP", "ops-ledger", "controller");
  const preview = await bridge.dryRun(journal.id);
  assert.ok(preview.blockReason);
  assert.equal((await new FinService(db, WS).listJournals()).length, 0);
  await assert.rejects(() => bridge.approveAndPost(journal.id, HUMAN), /no approved Fin map/i);
});

test("AC-08: control, inactive, or missing Fin account refuses post", async () => {
  const db = new MemoryAdapter();
  const { bridge, journal } = await readyBridge(db);
  await bridge.upsertMap("receivables", "1100", "controller");
  await assert.rejects(() => bridge.approveAndPost(journal.id, HUMAN), /control account/i);
  const fin = new FinService(db, WS);
  await fin.upsertAccount({
    code: "1102",
    name: "Inactive receivables",
    type: "Asset",
    subType: "Current Asset",
    nature: "Debit",
    isControl: false,
    isActive: false,
    openingBalance: 0,
  });
  await bridge.upsertMap("receivables", "1102", "controller");
  await assert.rejects(() => bridge.approveAndPost(journal.id, HUMAN), /inactive/i);
  await bridge.upsertMap("receivables", "9999", "controller");
  await assert.rejects(() => bridge.approveAndPost(journal.id, HUMAN), /does not exist/i);
});

test("AC-09: unmapped entity refuses; MHLP stamps MHLP not GNV-RE", async () => {
  const db = new MemoryAdapter();
  await seedFin(db, WS);
  const { journal } = await postArInvoice(db, WS, "MHLP");
  const bridge = new BridgeService(db, db, WS);
  await bridge.setEnabled(true, "controller");
  await bridge.upsertMap("receivables", "1101", "controller");
  await bridge.upsertMap("base_rent", "4000", "controller");
  await assert.rejects(() => bridge.approveAndPost(journal.id, HUMAN), /unmapped/i);

  await seedBud(db, WS);
  await bridge.setEntityMode("MHLP", "ops-ledger", "controller");
  const link = await bridge.approveAndPost(journal.id, HUMAN);
  assert.equal(link.canonicalEntityId, "MHLP");
  const fin = await new FinService(db, WS).getJournal(link.finJournalId!);
  assert.equal(fin?.entityId, "MHLP");
  assert.notEqual(fin?.entityId, "GNV-RE");
});

test("AC-09b: ambiguous alias refuses post", async () => {
  const db = new MemoryAdapter();
  const { bridge, journal } = await readyBridge(db);
  // Force raw entity that is not canonical by rewriting is forbidden; instead propose two aliases
  // onto a synthetic source code stored only for this test via a second journal path:
  // create alias collision by approving same alias? Service prevents duplicates.
  // Ambiguous requires two approved aliases with same normalized value — blocked by propose.
  // Use gate ambiguous by inserting two approved rows directly.
  await db.put("entity_aliases", {
    id: "a1",
    workspaceId: WS,
    canonicalEntityId: "MHLP",
    alias: "EXT-1",
    aliasNormalized: "EXT-1",
    sourceSystem: "ar",
    status: "approved",
    proposedBy: "t",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  });
  await db.put("entity_aliases", {
    id: "a2",
    workspaceId: WS,
    canonicalEntityId: "GNV-RE",
    alias: "EXT-1",
    aliasNormalized: "EXT-1",
    sourceSystem: "cdm",
    status: "approved",
    proposedBy: "t",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  });
  const raw = structuredClone(journal);
  raw.entityId = "EXT-1";
  await db.put("ar_journals", raw);
  await assert.rejects(() => bridge.approveAndPost(journal.id, HUMAN), /ambiguous/i);
});

test("AC-10: closed Fin period refuses post", async () => {
  const db = new MemoryAdapter();
  await seedBud(db, WS);
  await seedFin(db, WS, "Closed");
  const { journal } = await postArInvoice(db, WS);
  const bridge = new BridgeService(db, db, WS);
  await bridge.setEnabled(true, "controller");
  await bridge.setEntityMode("MHLP", "ops-ledger", "controller");
  await bridge.upsertMap("receivables", "1101", "controller");
  await bridge.upsertMap("base_rent", "4000", "controller");
  await assert.rejects(() => bridge.approveAndPost(journal.id, HUMAN), /Closed/i);
});

test("AC-11: server adapter refuses bridge post", async () => {
  const db = new MemoryAdapter();
  const { journal } = await readyBridge(db);
  const serverish: StorageAdapter = {
    kind: "server",
    label: "fake cloud",
    put: (...args) => db.put(...args),
    putMany: (...args) => db.putMany(...args),
    get: (...args) => db.get(...args),
    getAll: (...args) => db.getAll(...args),
    getByIndex: (...args) => db.getByIndex(...args),
    delete: (...args) => db.delete(...args),
  };
  const bridge = new BridgeService(serverish, db, WS);
  await assert.rejects(() => bridge.approveAndPost(journal.id, HUMAN), /refuses/i);
});

test("AC-12: workspace isolation for maps and links", async () => {
  const db = new MemoryAdapter();
  const { bridge, journal } = await readyBridge(db, WS);
  await bridge.approveAndPost(journal.id, HUMAN);
  await seedBud(db, WS_B);
  const other = new BridgeService(db, db, WS_B);
  assert.equal((await other.listMaps()).length, 0);
  assert.equal((await other.listLinks()).length, 0);
  assert.equal((await other.listCandidates()).length, 0);
});

test("AC-15: failed post leaves needs_repair and retry does not duplicate Fin journal", async () => {
  const db = new MemoryAdapter();
  await seedBud(db, WS);
  await seedFin(db, WS);
  const { journal } = await postArInvoice(db, WS);
  let failOnce = true;
  const bridge = new BridgeService(db, db, WS, {
    beforePost: async () => {
      if (failOnce) {
        failOnce = false;
        throw new Error("simulated post failure");
      }
    },
  });
  await bridge.setEnabled(true, "controller");
  await bridge.setEntityMode("MHLP", "ops-ledger", "controller");
  await bridge.upsertMap("receivables", "1101", "controller");
  await bridge.upsertMap("base_rent", "4000", "controller");
  await assert.rejects(() => bridge.approveAndPost(journal.id, HUMAN), /simulated post failure/);
  const links = await bridge.listLinks();
  assert.equal(links[0]?.status, "needs_repair");
  const draftId = links[0]?.finJournalId;
  assert.ok(draftId);
  assert.equal((await new FinService(db, WS).getJournal(draftId!))?.status, "Draft");
  const repaired = await bridge.approveAndPost(journal.id, HUMAN);
  assert.equal(repaired.status, "posted");
  assert.equal(repaired.finJournalId, draftId);
  assert.equal((await new FinService(db, WS).listJournals()).length, 1);
});

test("AC-16: AR reversal after bridge posts Fin reversal", async () => {
  const db = new MemoryAdapter();
  const { ar, invoice, journal, bridge } = await readyBridge(db);
  const link = await bridge.approveAndPost(journal.id, HUMAN);
  await ar.requestInvoiceReversal(invoice.id, "test reverse");
  await ar.approveInvoiceReversal(invoice.id, "2026-10-06");
  const book = await ar.book(WS);
  const reversal = book.journals.find((j) => j.sourceType === "reversal" && j.reverses === journal.id);
  assert.ok(reversal);
  const revLink = await bridge.approveAndPost(reversal!.id, HUMAN);
  assert.equal(revLink.status, "posted");
  const finRev = await new FinService(db, WS).getJournal(revLink.finJournalId!);
  assert.equal(finRev?.type, "Reversal");
  assert.equal(finRev?.reversalOf, link.finJournalId);
  assert.equal(finRev?.entityId, "MHLP");
});

test("AC-17: import-ledger entity never posts even if bridge is on", async () => {
  const db = new MemoryAdapter();
  await seedBud(db, WS);
  await seedFin(db, WS);
  const { journal } = await postArInvoice(db, WS);
  const bridge = new BridgeService(db, db, WS);
  await bridge.setEnabled(true, "controller");
  await bridge.upsertMap("receivables", "1101", "controller");
  await bridge.upsertMap("base_rent", "4000", "controller");
  assert.equal(await bridge.modeFor("MHLP"), "import-ledger");
  await assert.rejects(() => bridge.approveAndPost(journal.id, HUMAN), /import-ledger/i);
});
