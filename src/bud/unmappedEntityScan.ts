/**
 * FND-03b/c3 — Read-only collectors for the unmapped entity queue.
 * Does not rewrite source records. FND-03c3 adds ROS soft-ref scan (demo data).
 */

import type { StorageAdapter } from "../integrations/service/storage.ts";
import { baseEntities } from "../integrations/service/master.ts";
import { properties as rosProperties, tenants as rosTenants } from "../rental-os/data.ts";
import { buildBudEntityGate } from "./budEntityGate.ts";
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

/**
 * FND-03c3 — ROS soft entityId refs from demo Rental OS catalogs.
 * No RosService persistence store on this build; scan is read-only demo data.
 */
export function scanRosEntityIds(): UnmappedScanSource {
  const ids = [
    ...rosProperties.map((property) => property.entityId),
    ...rosTenants.map((tenant) => tenant.entityId),
  ]
    .map((id) => id?.trim())
    .filter((id): id is string => Boolean(id));
  return { sourceSystem: "ros", entityIds: ids };
}

export interface RosSoftRefWarning {
  source: "property" | "tenant";
  recordId: string;
  label: string;
  entityId: string;
  message: string;
}

/** Soft warnings for ROS demo soft-refs that Bud does not resolve. */
export async function rosSoftRefWarnings(
  adapter: StorageAdapter,
  workspaceId: string,
): Promise<RosSoftRefWarning[]> {
  const gate = await buildBudEntityGate(adapter, workspaceId);
  const warnings: RosSoftRefWarning[] = [];

  for (const property of rosProperties) {
    const result = gate.resolve(property.entityId);
    if (result.kind === "approved") continue;
    warnings.push({
      source: "property",
      recordId: property.id,
      label: property.name,
      entityId: property.entityId,
      message:
        result.kind === "ambiguous"
          ? `ROS property ${property.code} entity “${property.entityId}” is ambiguous in Bud aliases.`
          : `ROS property ${property.code} entity “${property.entityId}” is unmapped in Bud.`,
    });
  }

  for (const tenant of rosTenants) {
    const result = gate.resolve(tenant.entityId);
    if (result.kind === "approved") continue;
    warnings.push({
      source: "tenant",
      recordId: tenant.id,
      label: tenant.name,
      entityId: tenant.entityId,
      message:
        result.kind === "ambiguous"
          ? `ROS tenant ${tenant.code} entity “${tenant.entityId}” is ambiguous in Bud aliases.`
          : `ROS tenant ${tenant.code} entity “${tenant.entityId}” is unmapped in Bud.`,
    });
  }

  return warnings;
}

export async function collectUnmappedScanSources(
  adapter: StorageAdapter,
  workspaceId: string,
): Promise<UnmappedScanSource[]> {
  const ar = await scanArEntityIds(adapter, workspaceId);
  return [ar, scanCdmBaseEntityIds(), scanRosEntityIds()];
}
