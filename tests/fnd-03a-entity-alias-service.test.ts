/**
 * FND-03a — Legal entity alias registry service tests (spec T1–T7).
 */
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { MemoryAdapter } from "../src/integrations/service/storage.ts";
import { BudService } from "../src/bud/budService.ts";
import {
  clearEntityAliasServiceCache,
  getEntityAliasService,
} from "../src/bud/entityAliasService.ts";

const WS_A = "workspace-alpha";
const WS_B = "workspace-beta";

/** Entity primary key must be unique in the shared adapter (IDB keyPath = id). */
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
  return bud;
}

beforeEach(() => {
  clearEntityAliasServiceCache();
});

test("T1: propose + approve alias resolves", async () => {
  const db = new MemoryAdapter();
  await seedGnv(db, WS_A);
  const svc = getEntityAliasService(db, WS_A);

  const proposed = await svc.proposeAlias({
    canonicalEntityId: "GNV-RE",
    alias: "GNVRE-EXT",
    sourceSystem: "excel",
    proposedBy: "analyst",
  });
  assert.equal(proposed.status, "proposed");

  const before = await svc.resolve("GNVRE-EXT");
  assert.equal(before.kind, "unmapped");

  await svc.approveAlias(proposed.id, "controller");
  const after = await svc.resolve("GNVRE-EXT");
  assert.equal(after.kind, "approved");
  if (after.kind === "approved") assert.equal(after.canonicalEntityId, "GNV-RE");
});

test("T2: rejected alias does not resolve", async () => {
  const db = new MemoryAdapter();
  await seedGnv(db, WS_A);
  const svc = getEntityAliasService(db, WS_A);
  const row = await svc.proposeAlias({
    canonicalEntityId: "GNV-RE",
    alias: "TEMP-CODE",
    sourceSystem: "ar",
    proposedBy: "analyst",
  });
  await svc.rejectAlias(row.id, "controller", "wrong portfolio");
  const result = await svc.resolve("TEMP-CODE");
  assert.equal(result.kind, "unmapped");
});

test("T3: duplicate alias in same workspace rejected", async () => {
  const db = new MemoryAdapter();
  await seedGnv(db, WS_A);
  const svc = getEntityAliasService(db, WS_A);
  await svc.proposeAlias({
    canonicalEntityId: "GNV-RE",
    alias: "DUP-1",
    sourceSystem: "cdm",
    proposedBy: "analyst",
  });
  await assert.rejects(
    () =>
      svc.proposeAlias({
        canonicalEntityId: "GNV-RE",
        alias: "dup-1",
        sourceSystem: "excel",
        proposedBy: "analyst",
      }),
    /already exists/i,
  );
});

test("T4: alias in WS_A does not resolve in WS_B", async () => {
  const db = new MemoryAdapter();
  await seedGnv(db, WS_A, "GNV-RE");
  await seedGnv(db, WS_B, "GNV-RE-WSB");

  const a = getEntityAliasService(db, WS_A);
  const row = await a.proposeAlias({
    canonicalEntityId: "GNV-RE",
    alias: "SHARED-LOOKING",
    sourceSystem: "ar",
    proposedBy: "analyst",
  });
  await a.approveAlias(row.id, "controller");

  const b = getEntityAliasService(db, WS_B);
  const result = await b.resolve("SHARED-LOOKING");
  assert.equal(result.kind, "unmapped");
});

test("T5: unmapped report lists AR MHLP when no Bud MHLP and no approved alias", async () => {
  const db = new MemoryAdapter();
  await seedGnv(db, WS_A);
  const svc = getEntityAliasService(db, WS_A);

  const rows = await svc.listUnmapped([
    { sourceSystem: "ar", entityIds: ["MHLP", "MHLP", "GNV-RE"] },
  ]);

  assert.equal(rows.length, 1);
  assert.equal(rows[0].aliasNormalized, "MHLP");
  assert.equal(rows[0].occurrences, 2);
  assert.equal(rows[0].sourceSystem, "ar");
});

test("T6: MHLP→GNV-RE is not seeded by default", async () => {
  const db = new MemoryAdapter();
  await seedGnv(db, WS_A);
  const svc = getEntityAliasService(db, WS_A);

  const aliases = await svc.listAliases();
  assert.equal(aliases.length, 0);

  const resolved = await svc.resolve("MHLP");
  assert.equal(resolved.kind, "unmapped");

  // Explicit approve path still works if a human chooses it later — not auto.
  const proposed = await svc.proposeAlias({
    canonicalEntityId: "GNV-RE",
    alias: "MHLP",
    sourceSystem: "other",
    proposedBy: "human",
    notes: "Requires verified legal evidence — not a default.",
  });
  await svc.approveAlias(proposed.id, "controller");
  const after = await svc.resolve("MHLP");
  assert.equal(after.kind, "approved");
});

test("T7: factory returns workspace-isolated instances", () => {
  const db = new MemoryAdapter();
  const a = getEntityAliasService(db, WS_A);
  const a2 = getEntityAliasService(db, WS_A);
  const b = getEntityAliasService(db, WS_B);
  assert.equal(a, a2);
  assert.notEqual(a, b);
});

test("FND-03a: direct Bud canonical id resolves without alias row", async () => {
  const db = new MemoryAdapter();
  await seedGnv(db, WS_A);
  const result = await getEntityAliasService(db, WS_A).resolve("GNV-RE");
  assert.equal(result.kind, "approved");
  if (result.kind === "approved") assert.equal(result.canonicalEntityId, "GNV-RE");
});

test("FND-03a: cannot propose alias to missing canonical", async () => {
  const db = new MemoryAdapter();
  const svc = getEntityAliasService(db, WS_A);
  await assert.rejects(
    () =>
      svc.proposeAlias({
        canonicalEntityId: "NO-SUCH",
        alias: "X",
        sourceSystem: "other",
        proposedBy: "analyst",
      }),
    /not found/i,
  );
});

test("FND-03a: empty workspaceId rejected by factory", () => {
  const db = new MemoryAdapter();
  assert.throws(() => getEntityAliasService(db, ""), /workspaceId is required/);
});
