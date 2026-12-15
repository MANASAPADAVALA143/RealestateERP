/**
 * FND-03c3 — AR mapped-entity guard, ROS soft-ref warnings, analyst entity scope.
 */
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { BudService } from "../src/bud/budService.ts";
import { buildBudEntityGate } from "../src/bud/budEntityGate.ts";
import {
  clearEntityAliasServiceCache,
  getEntityAliasService,
} from "../src/bud/entityAliasService.ts";
import { expandEntityScope } from "../src/bud/entityScope.ts";
import {
  collectUnmappedScanSources,
  rosSoftRefWarnings,
  scanRosEntityIds,
} from "../src/bud/unmappedEntityScan.ts";
import { inScope } from "../src/integrations/engine/metrics.ts";
import { IntegrationService } from "../src/integrations/service/service.ts";
import { MemoryAdapter } from "../src/integrations/service/storage.ts";
import { DEFAULT_TENANT } from "../src/integrations/service/master.ts";
import { ArService } from "../src/ar/service/arService.ts";

const WS = DEFAULT_TENANT;

beforeEach(() => {
  clearEntityAliasServiceCache();
});

async function seedGnv(db: MemoryAdapter, ws = WS) {
  const bud = new BudService(db, ws);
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
  return bud;
}

test("C3-1: GNV-only upsert leaves MHLP unmapped; product seed maps MHLP as itself (FND-03d)", async () => {
  const db = new MemoryAdapter();
  await seedGnv(db);
  const gateGnvOnly = await buildBudEntityGate(db, WS);
  assert.equal(gateGnvOnly.resolve("MHLP").kind, "unmapped");
  assert.equal(gateGnvOnly.resolve("GNV-RE").kind, "approved");

  await new BudService(db, WS).seedDefaultEntities();
  const gateSeeded = await buildBudEntityGate(db, WS);
  const mhlp = gateSeeded.resolve("MHLP");
  assert.equal(mhlp.kind, "approved");
  if (mhlp.kind === "approved") {
    assert.equal(mhlp.canonicalEntityId, "MHLP");
    assert.notEqual(mhlp.canonicalEntityId, "GNV-RE");
  }
});

test("C3-2: requireMappedEntity off allows post with unmapped MHLP", async () => {
  const integration = new IntegrationService(new MemoryAdapter());
  const ar = new ArService(integration);
  const tenant = await ar.saveTenant({
    workspaceId: WS,
    code: "T-C3-1",
    name: "Guard Off Tenant",
    entityId: "MHLP",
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
  const settings = await ar.settings(WS);
  assert.equal(settings.requireMappedEntity, false);
  const invoice = await ar.createManualInvoice(WS, {
    tenantId: tenant.id,
    invoiceDate: "2026-10-01",
    dueDate: "2026-10-06",
    lines: [{ chargeType: "base_rent", description: "Rent", amount: 100 }],
  });
  await ar.approveInvoice(invoice.id);
  const posted = await ar.postInvoice(invoice.id);
  assert.equal(posted.status, "Posted");
  assert.equal(posted.entityId, "MHLP");
});

test("C3-2: requireMappedEntity on blocks post for unmapped MHLP", async () => {
  const integration = new IntegrationService(new MemoryAdapter());
  const ar = new ArService(integration);
  await seedGnv(integration.storage as MemoryAdapter);
  const tenant = await ar.saveTenant({
    workspaceId: WS,
    code: "T-C3-2",
    name: "Guard On Tenant",
    entityId: "MHLP",
    propertyId: "MER-1790",
    propertyName: "1790 Meridian Blvd",
    building: "A",
    unit: "2",
    contactName: "",
    email: "",
    phone: "",
    billingFrequency: "monthly",
    paymentTermsDays: 5,
    currency: "USD",
    collectionOwner: "CFO",
    status: "Active",
  });
  const settings = await ar.settings(WS);
  await ar.saveSettings({ ...settings, requireMappedEntity: true, approvals: { ...settings.approvals, invoices: false } }, "enable guard");

  await assert.rejects(
    () =>
      ar.createManualInvoice(WS, {
        tenantId: tenant.id,
        invoiceDate: "2026-10-01",
        dueDate: "2026-10-06",
        lines: [{ chargeType: "base_rent", description: "Rent", amount: 100 }],
      }),
    /unmapped/i,
  );

  // Create with guard off, then enable and block post.
  await ar.saveSettings({ ...settings, requireMappedEntity: false, approvals: { ...settings.approvals, invoices: false } }, "disable for draft");
  const invoice = await ar.createManualInvoice(WS, {
    tenantId: tenant.id,
    invoiceDate: "2026-10-01",
    dueDate: "2026-10-06",
    lines: [{ chargeType: "base_rent", description: "Rent", amount: 100 }],
  });
  await ar.saveSettings({ ...(await ar.settings(WS)), requireMappedEntity: true }, "re-enable guard");
  await assert.rejects(() => ar.postInvoice(invoice.id), /unmapped/i);
  assert.equal((await ar.book(WS)).invoices.find((row) => row.id === invoice.id)?.entityId, "MHLP");
});

test("C3-2: approved Meridian alias allows post when guard on", async () => {
  const integration = new IntegrationService(new MemoryAdapter());
  const ar = new ArService(integration);
  const db = integration.storage as MemoryAdapter;
  await seedGnv(db);
  const bud = new BudService(db, WS);
  await bud.upsertEntity({
    id: "MER-MHLP",
    code: "MER-HOLD",
    name: "Meridian Holdings LP",
    type: "Partnership",
    currency: "USD",
    country: "United States",
    fiscalYearStartMonth: 1,
    isHoldingCompany: true,
    status: "Active",
  });
  const aliases = getEntityAliasService(db, WS);
  const proposed = await aliases.proposeAlias({
    canonicalEntityId: "MER-MHLP",
    alias: "MHLP",
    sourceSystem: "ar",
    proposedBy: "analyst",
  });
  await aliases.approveAlias(proposed.id, "controller");

  const tenant = await ar.saveTenant({
    workspaceId: WS,
    code: "T-C3-3",
    name: "Mapped Tenant",
    entityId: "MHLP",
    propertyId: "MER-1790",
    propertyName: "1790 Meridian Blvd",
    building: "A",
    unit: "3",
    contactName: "",
    email: "",
    phone: "",
    billingFrequency: "monthly",
    paymentTermsDays: 5,
    currency: "USD",
    collectionOwner: "CFO",
    status: "Active",
  });
  const settings = await ar.settings(WS);
  await ar.saveSettings({ ...settings, requireMappedEntity: true, approvals: { ...settings.approvals, invoices: false } }, "guard on");
  const invoice = await ar.createManualInvoice(WS, {
    tenantId: tenant.id,
    invoiceDate: "2026-10-01",
    dueDate: "2026-10-06",
    lines: [{ chargeType: "base_rent", description: "Rent", amount: 250 }],
  });
  const posted = await ar.postInvoice(invoice.id);
  assert.equal(posted.status, "Posted");
  assert.equal(posted.entityId, "MHLP", "historical/stored id is not rewritten");
});

test("C3-3: ROS soft-ref scan includes demo entity ids and warns when unmapped", async () => {
  const db = new MemoryAdapter();
  const ros = scanRosEntityIds();
  assert.ok(ros.entityIds.includes("GNV-RE"));
  assert.ok(ros.entityIds.includes("GNV-PROP"));

  const warningsBefore = await rosSoftRefWarnings(db, WS);
  assert.ok(warningsBefore.length > 0);

  await seedGnv(db);
  const bud = new BudService(db, WS);
  await bud.upsertEntity({
    id: "GNV-PROP",
    code: "GNV-PROP",
    name: "Gnanova Properties LLP",
    type: "LLP",
    currency: "INR",
    country: "India",
    fiscalYearStartMonth: 4,
    isHoldingCompany: false,
    status: "Active",
  });
  await bud.upsertEntity({
    id: "GNV-INFRA",
    code: "GNV-INFRA",
    name: "Gnanova Infrastructure Ltd",
    type: "Private Limited",
    currency: "INR",
    country: "India",
    fiscalYearStartMonth: 4,
    isHoldingCompany: false,
    status: "Active",
  });
  const warningsAfter = await rosSoftRefWarnings(db, WS);
  assert.equal(warningsAfter.length, 0);

  const sources = await collectUnmappedScanSources(db, WS);
  assert.ok(sources.some((source) => source.sourceSystem === "ros"));
});

test("C3-4: expandEntityScope matches alias and canonical on published rows", async () => {
  const db = new MemoryAdapter();
  await seedGnv(db);
  const bud = new BudService(db, WS);
  await bud.upsertEntity({
    id: "MER-MHLP",
    code: "MER-HOLD",
    name: "Meridian Holdings LP",
    type: "Partnership",
    currency: "USD",
    country: "United States",
    fiscalYearStartMonth: 1,
    isHoldingCompany: true,
    status: "Active",
  });
  const aliases = getEntityAliasService(db, WS);
  const proposed = await aliases.proposeAlias({
    canonicalEntityId: "MER-MHLP",
    alias: "MHLP",
    sourceSystem: "cdm",
    proposedBy: "analyst",
  });
  await aliases.approveAlias(proposed.id, "controller");
  const gate = await buildBudEntityGate(db, WS);
  const approved = await aliases.listAliases({ status: "approved" });
  const expanded = expandEntityScope({ entity: "MHLP" }, gate, approved);
  assert.equal(expanded.entity, "MER-MHLP");
  assert.ok(expanded.entityMatchIds?.includes("MHLP"));
  assert.ok(expanded.entityMatchIds?.includes("MER-MHLP"));

  const rawRecord = {
    id: "1",
    tenantId: WS,
    jobId: "j",
    category: "gl_transactions" as const,
    row: 1,
    status: "imported" as const,
    sourceSystem: "test",
    sourceRecordId: "x",
    entityId: "MHLP",
    propertyId: "P004",
    period: "2026-09",
    values: {},
    raw: {},
    issues: [],
  };
  assert.equal(inScope(rawRecord, expanded), true);
  assert.equal(inScope(rawRecord, { entity: "GNV-RE" }), false);
});

test("C3-5: guard does not rewrite invoice entityId when mapping exists", async () => {
  const integration = new IntegrationService(new MemoryAdapter());
  const ar = new ArService(integration);
  const db = integration.storage as MemoryAdapter;
  await seedGnv(db);
  const bud = new BudService(db, WS);
  await bud.upsertEntity({
    id: "MER-MHLP",
    code: "MER-HOLD",
    name: "Meridian Holdings LP",
    type: "Partnership",
    currency: "USD",
    country: "United States",
    fiscalYearStartMonth: 1,
    isHoldingCompany: true,
    status: "Active",
  });
  const aliases = getEntityAliasService(db, WS);
  const row = await aliases.proposeAlias({
    canonicalEntityId: "MER-MHLP",
    alias: "MHLP",
    sourceSystem: "ar",
    proposedBy: "analyst",
  });
  await aliases.approveAlias(row.id, "controller");
  const tenant = await ar.saveTenant({
    workspaceId: WS,
    code: "T-C3-5",
    name: "No Rewrite",
    entityId: "MHLP",
    propertyId: "MER-1790",
    propertyName: "1790 Meridian Blvd",
    building: "A",
    unit: "5",
    contactName: "",
    email: "",
    phone: "",
    billingFrequency: "monthly",
    paymentTermsDays: 5,
    currency: "USD",
    collectionOwner: "CFO",
    status: "Active",
  });
  const settings = await ar.settings(WS);
  await ar.saveSettings({ ...settings, requireMappedEntity: true, approvals: { ...settings.approvals, invoices: false } }, "on");
  const invoice = await ar.createManualInvoice(WS, {
    tenantId: tenant.id,
    invoiceDate: "2026-11-01",
    dueDate: "2026-11-06",
    lines: [{ chargeType: "base_rent", description: "Rent", amount: 50 }],
  });
  await ar.postInvoice(invoice.id);
  const stored = (await ar.book(WS)).invoices.find((item) => item.id === invoice.id);
  assert.equal(stored?.entityId, "MHLP");
});
