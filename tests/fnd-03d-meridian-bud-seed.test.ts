/**
 * FND-03d — Option A Meridian Bud product seed.
 */
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { MemoryAdapter } from "../src/integrations/service/storage.ts";
import { BudService, clearBudServiceCache } from "../src/bud/budService.ts";
import {
  DEFAULT_LEGAL_ENTITIES,
  GNANOVA_ENTITY_CODES,
  MERIDIAN_ENTITY_CODES,
} from "../src/bud/defaultLegalEntities.ts";
import { buildBudEntityGate, labelEntityIds } from "../src/bud/budEntityGate.ts";
import {
  clearEntityAliasServiceCache,
  getEntityAliasService,
} from "../src/bud/entityAliasService.ts";

const WS_A = "workspace-alpha";
const WS_B = "workspace-beta";

beforeEach(() => {
  clearBudServiceCache();
  clearEntityAliasServiceCache();
});

test("FND-03d: seed creates six Meridian + three Gnanova entities with id = code", async () => {
  const db = new MemoryAdapter();
  const bud = new BudService(db, WS_A);
  await bud.seedDefaultEntities();
  const entities = await bud.listEntities();
  const ids = entities.map((e) => e.id).sort();
  assert.deepEqual(
    ids,
    [...GNANOVA_ENTITY_CODES, ...MERIDIAN_ENTITY_CODES].slice().sort(),
  );
  for (const entity of entities) {
    assert.equal(entity.id, entity.code);
    assert.equal(entity.workspaceId, WS_A);
  }
  for (const code of MERIDIAN_ENTITY_CODES) {
    const row = entities.find((e) => e.id === code)!;
    assert.equal(row.currency, "USD");
    assert.equal(row.consolidationGroup, "Meridian Ventures Group");
  }
  assert.equal(entities.find((e) => e.id === "GNV-RE")?.currency, "INR");
});

test("FND-03d: seed is idempotent and does not overwrite existing rows", async () => {
  const db = new MemoryAdapter();
  const bud = new BudService(db, WS_A);
  await bud.seedDefaultEntities();
  await bud.upsertEntity({
    id: "MHLP",
    code: "MHLP",
    name: "Operator-edited Meridian Holdings",
    type: "Partnership",
    currency: "USD",
    country: "United States",
    fiscalYearStartMonth: 1,
    isHoldingCompany: true,
    status: "Active",
  });
  await bud.seedDefaultEntities();
  const again = await bud.listEntities();
  assert.equal(again.length, DEFAULT_LEGAL_ENTITIES.length);
  assert.equal(again.find((e) => e.id === "MHLP")?.name, "Operator-edited Meridian Holdings");
});

test("FND-03d: additive seed fills Meridian when only Gnanova exists", async () => {
  const db = new MemoryAdapter();
  const bud = new BudService(db, WS_A);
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
  await bud.seedDefaultEntities();
  const ids = (await bud.listEntities()).map((e) => e.id);
  assert.ok(ids.includes("GNV-RE"));
  for (const code of MERIDIAN_ENTITY_CODES) assert.ok(ids.includes(code), `missing ${code}`);
  assert.ok(ids.includes("GNV-PROP"));
  assert.ok(ids.includes("GNV-INFRA"));
});

test("FND-03d: MHLP resolves as itself, never as GNV-RE; no cross-portfolio alias seeded", async () => {
  const db = new MemoryAdapter();
  const bud = new BudService(db, WS_A);
  await bud.seedDefaultEntities();

  const gate = await buildBudEntityGate(db, WS_A);
  const mhlp = gate.resolve("MHLP");
  assert.equal(mhlp.kind, "approved");
  if (mhlp.kind === "approved") {
    assert.equal(mhlp.canonicalEntityId, "MHLP");
    assert.notEqual(mhlp.canonicalEntityId, "GNV-RE");
  }
  const gnv = gate.resolve("GNV-RE");
  assert.equal(gnv.kind, "approved");
  if (gnv.kind === "approved") assert.equal(gnv.canonicalEntityId, "GNV-RE");

  const aliases = await getEntityAliasService(db, WS_A).listAliases();
  assert.equal(aliases.length, 0);
  const cross = aliases.find(
    (a) =>
      a.alias.toUpperCase() === "MHLP" && a.canonicalEntityId === "GNV-RE",
  );
  assert.equal(cross, undefined);

  const labels = await labelEntityIds(db, WS_A, ["MHLP", "GNV-RE"]);
  assert.equal(labels.get("MHLP")?.status, "mapped");
  assert.equal(labels.get("MHLP")?.canonicalEntityId, "MHLP");
  assert.equal(labels.get("GNV-RE")?.status, "mapped");
});

test("FND-03d: workspace isolation — Meridian seed in WS_A does not map WS_B", async () => {
  const db = new MemoryAdapter();
  await new BudService(db, WS_A).seedDefaultEntities();

  const gateB = await buildBudEntityGate(db, WS_B);
  assert.equal(gateB.resolve("MHLP").kind, "unmapped");
  assert.equal(gateB.resolve("GNV-RE").kind, "unmapped");

  const labelsB = await labelEntityIds(db, WS_B, ["MHLP", "GNV-RE"]);
  assert.equal(labelsB.get("MHLP")?.status, "unmapped");
  assert.equal(labelsB.get("GNV-RE")?.status, "unmapped");

  const listB = await new BudService(db, WS_B).listEntities();
  assert.equal(listB.length, 0);
});

test("FND-03d: portfolios remain separate legal persons after seed", async () => {
  const db = new MemoryAdapter();
  await new BudService(db, WS_A).seedDefaultEntities();
  const entities = await new BudService(db, WS_A).listEntities();
  const meridian = entities.filter((e) => MERIDIAN_ENTITY_CODES.includes(e.id as typeof MERIDIAN_ENTITY_CODES[number]));
  const gnanova = entities.filter((e) => GNANOVA_ENTITY_CODES.includes(e.id as typeof GNANOVA_ENTITY_CODES[number]));
  assert.equal(meridian.length, 6);
  assert.equal(gnanova.length, 3);
  assert.ok(meridian.every((e) => e.consolidationGroup === "Meridian Ventures Group"));
  assert.ok(gnanova.every((e) => e.consolidationGroup !== "Meridian Ventures Group"));
  assert.ok(!entities.some((e) => e.id === "MHLP" && e.id === "GNV-RE"));
});
