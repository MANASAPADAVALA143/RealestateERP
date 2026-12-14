/**
 * FND-03b — Read-only collectors for the unmapped entity queue.
 * Does not rewrite source records or change CDM/AR validation (FND-03c).
 */

import type { StorageAdapter } from "../integrations/service/storage.ts";
import { baseEntities } from "../integrations/service/master.ts";
import type { UnmappedScanSource } from "./entityAliasTypes.ts";

/** Collect distinct entityId values from AR invoices in this workspace. */
export async function scanArEntityIds(
  adapter: StorageAdapter,
  workspaceId: string,
): Promise<UnmappedScanSource> {
  const invoices = await adapter.getByIndex<{ workspaceId: string; entityId?: string }>(
    "ar_invoices",
    "workspaceId",
    workspaceId,
  );
  const ids = invoices
    .map((row) => row.entityId?.trim())
    .filter((id): id is string => Boolean(id));
  return { sourceSystem: "ar", entityIds: ids };
}

/** CDM demo / base entity master codes (static catalog — not Bud). */
export function scanCdmBaseEntityIds(): UnmappedScanSource {
  return {
    sourceSystem: "cdm",
    entityIds: baseEntities.map((entity) => entity.id),
  };
}

export async function collectUnmappedScanSources(
  adapter: StorageAdapter,
  workspaceId: string,
): Promise<UnmappedScanSource[]> {
  const ar = await scanArEntityIds(adapter, workspaceId);
  return [ar, scanCdmBaseEntityIds()];
}
