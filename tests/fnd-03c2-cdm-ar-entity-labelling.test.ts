/**
 * FND-03c2 — CDM Bud entity gate + AR labelling (no historical rewrites).
 */
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { BudService } from "../src/bud/budService.ts";
import {
  buildBudEntityGate,
  buildGateFromSnapshot,
  entityDisplayFromResolve,
  labelEntityIds,
  mergeBudAliasesOverCdmLinks,
} from "../src/bud/budEntityGate.ts";
import {
  clearEntityAliasServiceCache,
  getEntityAliasService,
  normalizeAlias,
} from "../src/bud/entityAliasService.ts";
import { categoryById } from "../src/integrations/engine/categories.ts";
import { validateRows, type ValidationContext } from "../src/integrations/engine/validate.ts";
import { IntegrationService } from "../src/integrations/service/service.ts";
import { MemoryAdapter } from "../src/integrations/service/storage.ts";
import { DEFAULT_TENANT } from "../src/integrations/service/master.ts";
import { seedMeridianBudEntities } from "./helpers/meridianBudSeed.ts";

const WS = DEFAULT_TENANT;
const WS_B = "workspace-beta";

beforeEach(() => {
  clearEntityAliasServiceCache();
});

async function seedGnv(db: MemoryAdapter, ws: string, entityId = "GNV-RE") {
  const bud = new BudService(db, ws);
  await bud.upsertEntity({
    id: entityId,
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

function glContext(gate: ValidationContext["budEntityGate"]): ValidationContext {
  return {
    master: {
      properties: [{ id: "MER-1790", name: "1790 Meridian Blvd", aliases: [], source: "test" }],
      entities: [],
      accounts: [
        { code: "6110", type: "Expense", subtype: "", description: "Repairs" },
        { code: "2010", type: "Liability", subtype: "", description: "AP" },
      ],
    },
    propertyAliases: {},
    entityAliases: {},
    confirmedNew: [],
    existingKeys: new Map(),
    materiality: 0.01,
    dateOrders: {},
    budEntityGate: gate,
  };
}

function glRows(entityId: string) {
  const category = categoryById("gl_transactions");
  const headers = ["Trans ID", "Entity Code", "Property Code", "GL Account", "Post Date", "Debit", "Credit", "Memo"];
  const mapping = {
    transaction_id: 0,
    entity_id: 1,
    property_id: 2,
    account_code: 3,
    transaction_date: 4,
    debit: 5,
    credit: 6,
    description: 7,
  };
  const rows = [
    { row: 2, cells: ["JE-1", entityId, "MER-1790", "6110", "09/20/2026", 500, "", "Repair"] },
    { row: 3, cells: ["JE-2", entityId, "MER-1790", "2010", "09/20/2026", "", 500, "Repair"] },
  ];
  return { category, headers, mapping, rows };
}

const GL_CSV = (entityId: string) =>
  new TextEncoder().encode(
    `Trans ID,Entity Code,Property Code,GL Account,Post Date,Debit,Credit,Memo\r\nJE-1,${entityId},MER-1790,6110,09/20/2026,100,,x\r\nJE-2,${entityId},MER-1790,2010,09/20/2026,,100,x`,
  ).buffer as ArrayBuffer;

const GL_MAPPING = {
  transaction_id: "Trans ID",
  entity_id: "Entity Code",
  property_id: "Property Code",
  account_code: "GL Account",
  transaction_date: "Post Date",
  debit: "Debit",
  credit: "Credit",
  description: "Memo",
};

test("C2-6 / C2-2: MHLP blocks GL import when no Meridian Bud entity or approved alias", async () => {
  const db = new MemoryAdapter();
  await seedGnv(db, WS);
  const gate = await buildBudEntityGate(db, WS);
  const mhlp = gate.resolve("MHLP");
  assert.equal(mhlp.kind, "unmapped");

  const { category, headers, mapping, rows } = glRows("MHLP");
  const report = validateRows(category, headers, rows, mapping, glContext(gate));
  assert.equal(report.counts.error, 2);
  assert.ok(report.rows.every((row) => row.issues.some((issue) => issue.rule === "entity_unmatched")));
});

test("C2-5: approved MHLP → Meridian Bud entity (not GNV-RE) allows import", async () => {
  const db = new MemoryAdapter();
  await seedGnv(db, WS);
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
  // Proposed alone must still block.
  let gate = await buildBudEntityGate(db, WS);
  let g = glRows("MHLP");
  let report = validateRows(g.category, g.headers, g.rows, g.mapping, glContext(gate));
  assert.ok(report.counts.error >= 2, "proposed alias must not resolve");

  await aliases.approveAlias(proposed.id, "controller");
  gate = await buildBudEntityGate(db, WS);
  const resolved = gate.resolve("MHLP");
  assert.equal(resolved.kind, "approved");
  if (resolved.kind === "approved") assert.equal(resolved.canonicalEntityId, "MER-MHLP");
  assert.notEqual(resolved.kind === "approved" ? resolved.canonicalEntityId : "", "GNV-RE");

  g = glRows("MHLP");
  report = validateRows(g.category, g.headers, g.rows, g.mapping, glContext(gate));
  assert.equal(report.counts.error, 0);
  const match = report.matches.find((m) => m.kind === "entity" && normalizeAlias(m.sourceId) === "MHLP");
  assert.equal(match?.masterId, "MER-MHLP");
  assert.equal(match?.status, "alias");
});

test("C2-5: workspace isolation — alias in WS_A does not unlock WS_B imports", async () => {
  const db = new MemoryAdapter();
  await seedGnv(db, WS, "GNV-RE");
  await seedGnv(db, WS_B, "GNV-RE-B");
  const budA = new BudService(db, WS);
  await budA.upsertEntity({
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
  const a = getEntityAliasService(db, WS);
  const row = await a.proposeAlias({
    canonicalEntityId: "MER-MHLP",
    alias: "MHLP",
    sourceSystem: "ar",
    proposedBy: "analyst",
  });
  await a.approveAlias(row.id, "controller");

  const gateB = await buildBudEntityGate(db, WS_B);
  assert.equal(gateB.resolve("MHLP").kind, "unmapped");
  const g = glRows("MHLP");
  const report = validateRows(g.category, g.headers, g.rows, g.mapping, glContext(gateB));
  assert.ok(report.counts.error >= 2);
});

test("C2-3: Bud-approved alias precedence over CDM import-link aliases", () => {
  const cdmLinks = { MHLP: ["EXT-1"], OTHER: ["SHARED"] };
  const approved = [
    {
      id: "1",
      workspaceId: WS,
      canonicalEntityId: "MER-MHLP",
      alias: "SHARED",
      aliasNormalized: "SHARED",
      sourceSystem: "cdm" as const,
      status: "approved" as const,
      createdAt: "",
      updatedAt: "",
      proposedBy: "a",
      approvedBy: "b",
    },
  ];
  const merged = mergeBudAliasesOverCdmLinks(cdmLinks, approved);
  assert.ok(!merged.OTHER?.some((a) => normalizeAlias(a) === "SHARED"));
  assert.deepEqual(merged["MER-MHLP"], ["SHARED"]);
  assert.deepEqual(merged.MHLP, ["EXT-1"]);
});

test("C2-2: ambiguous approved aliases block transactional import", () => {
  const entities = [
    {
      id: "E1",
      workspaceId: WS,
      code: "E1",
      name: "One",
      type: "Other" as const,
      currency: "USD",
      country: "US",
      fiscalYearStartMonth: 1,
      isHoldingCompany: false,
      status: "Active" as const,
      createdAt: "",
      updatedAt: "",
    },
    {
      id: "E2",
      workspaceId: WS,
      code: "E2",
      name: "Two",
      type: "Other" as const,
      currency: "USD",
      country: "US",
      fiscalYearStartMonth: 1,
      isHoldingCompany: false,
      status: "Active" as const,
      createdAt: "",
      updatedAt: "",
    },
  ];
  const approved = [
    {
      id: "a1",
      workspaceId: WS,
      canonicalEntityId: "E1",
      alias: "DUP",
      aliasNormalized: "DUP",
      sourceSystem: "cdm" as const,
      status: "approved" as const,
      createdAt: "",
      updatedAt: "",
      proposedBy: "a",
    },
    {
      id: "a2",
      workspaceId: WS,
      canonicalEntityId: "E2",
      alias: "DUP",
      aliasNormalized: "DUP",
      sourceSystem: "excel" as const,
      status: "approved" as const,
      createdAt: "",
      updatedAt: "",
      proposedBy: "a",
    },
  ];
  const gate = buildGateFromSnapshot(entities, approved);
  assert.equal(gate.resolve("DUP").kind, "ambiguous");
  const g = glRows("DUP");
  const report = validateRows(g.category, g.headers, g.rows, g.mapping, glContext(gate));
  assert.ok(report.rows.every((row) => row.issues.some((issue) => issue.rule === "entity_ambiguous")));
});

test("C2-4: AR labelEntityIds marks MHLP unmapped and GNV-RE mapped without rewriting", async () => {
  const db = new MemoryAdapter();
  await seedGnv(db, WS);
  const labels = await labelEntityIds(db, WS, ["MHLP", "GNV-RE", "MHLP"]);
  assert.equal(labels.get("MHLP")?.status, "unmapped");
  assert.equal(labels.get("GNV-RE")?.status, "mapped");
  assert.equal(labels.get("GNV-RE")?.canonicalEntityId, "GNV-RE");

  const gate = await buildBudEntityGate(db, WS);
  const display = entityDisplayFromResolve("MHLP", gate.resolve("MHLP"), gate);
  assert.equal(display.status, "unmapped");
  assert.equal(display.raw, "MHLP");
});

test("C2-1: IntegrationService.context attaches Bud gate; commit fails for unmapped MHLP", async () => {
  const service = new IntegrationService(new MemoryAdapter());
  await seedGnv(service.storage as MemoryAdapter, WS);
  await service.connections(WS);
  const context = await service.context(WS, "gl_transactions", ["Entity Code"], {});
  assert.ok(context.budEntityGate);
  assert.equal(context.budEntityGate.resolve("MHLP").kind, "unmapped");

  const csv = GL_CSV("MHLP");
  const connectionId = IntegrationService.defaultConnectionId(WS, "excel");
  const job = await service.commit({
    tenantId: WS,
    connectionId,
    syncMode: "incremental",
    category: "gl_transactions",
    fileName: "gl.csv",
    bytes: csv,
    fileSize: csv.byteLength,
    sheetName: "Sheet1",
    headerRow: 0,
    mapping: GL_MAPPING,
    dateOrders: {},
  });
  assert.equal(job.successfulRecords, 0);
  assert.ok(job.failedRecords >= 2);
  const records = await service.records(job.id);
  assert.ok(records.some((record) => record.issues.some((issue) => issue.rule === "entity_unmatched")));
});

test("C2-5 regression: Meridian Bud seed unlocks MHLP for acceptance-style commit", async () => {
  const service = new IntegrationService(new MemoryAdapter());
  await seedMeridianBudEntities(service.storage as MemoryAdapter, WS);
  await service.connections(WS);
  const csv = GL_CSV("MHLP");
  const connectionId = IntegrationService.defaultConnectionId(WS, "excel");
  const job = await service.commit({
    tenantId: WS,
    connectionId,
    syncMode: "incremental",
    category: "gl_transactions",
    fileName: "gl.csv",
    bytes: csv,
    fileSize: csv.byteLength,
    sheetName: "Sheet1",
    headerRow: 0,
    mapping: GL_MAPPING,
    dateOrders: {},
  });
  assert.ok(job.successfulRecords >= 2, `expected success, failed=${job.failedRecords}`);
  const records = await service.records(job.id);
  const imported = records.filter((record) => record.status === "imported");
  assert.ok(imported.every((record) => record.entityId === "MHLP"));
});
