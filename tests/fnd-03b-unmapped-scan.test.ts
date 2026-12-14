/** FND-03b — unmapped scan collectors (read-only). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { MemoryAdapter } from "../src/integrations/service/storage.ts";
import {
  collectUnmappedScanSources,
  scanCdmBaseEntityIds,
  scanArEntityIds,
} from "../src/bud/unmappedEntityScan.ts";
import { getEntityAliasService } from "../src/bud/entityAliasService.ts";
import { BudService } from "../src/bud/budService.ts";

const WS = "workspace-ui";

test("FND-03b: CDM base catalog includes MHLP and not GNV-RE", () => {
  const source = scanCdmBaseEntityIds();
  assert.equal(source.sourceSystem, "cdm");
  assert.ok(source.entityIds.includes("MHLP"));
  assert.ok(!source.entityIds.includes("GNV-RE"));
});

test("FND-03b: AR scan + CDM feed unmapped queue without rewriting invoices", async () => {
  const db = new MemoryAdapter();
  await db.put("ar_invoices", {
    id: "inv-1",
    workspaceId: WS,
    entityId: "MHLP",
  });
  await db.put("ar_invoices", {
    id: "inv-2",
    workspaceId: WS,
    entityId: "MHLP",
  });

  const bud = new BudService(db, WS);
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

  const ar = await scanArEntityIds(db, WS);
  assert.deepEqual(ar.entityIds, ["MHLP", "MHLP"]);

  const sources = await collectUnmappedScanSources(db, WS);
  const unmapped = await getEntityAliasService(db, WS).listUnmapped(sources);
  assert.ok(unmapped.some((row) => row.aliasNormalized === "MHLP"));

  const still = await db.get<{ entityId: string }>("ar_invoices", "inv-1");
  assert.equal(still?.entityId, "MHLP");
});
