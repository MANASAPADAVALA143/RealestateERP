/**
 * FND-03c2 — Sync Bud entity resolve gate for CDM validation and AR labelling.
 * Prefers approved aliases / canonical Bud ids over CDM import-link aliases.
 * Does not rewrite stored AR/CDM entityId values.
 */

import type { StorageAdapter } from "../integrations/service/storage.ts";
import { getBudService } from "./budService.ts";
import { getEntityAliasService, normalizeAlias } from "./entityAliasService.ts";
import type { EntityAlias, ResolveResult } from "./entityAliasTypes.ts";
import type { LegalEntity } from "./types.ts";

export interface BudEntityGate {
  /** Workspace-scoped sync resolve (same rules as EntityAliasService.resolve). */
  resolve(alias: string): ResolveResult;
  entityById(id: string): LegalEntity | undefined;
}

export type EntityDisplayStatus = "mapped" | "unmapped" | "ambiguous";

export interface EntityDisplay {
  raw: string;
  status: EntityDisplayStatus;
  /** Bud canonical id when mapped. */
  canonicalEntityId?: string;
  canonicalCode?: string;
  canonicalName?: string;
}

function canonicalHit(entities: LegalEntity[], raw: string): LegalEntity | undefined {
  const n = normalizeAlias(raw);
  return entities.find((e) => normalizeAlias(e.id) === n || normalizeAlias(e.code) === n);
}

export function buildGateFromSnapshot(
  entities: LegalEntity[],
  approvedAliases: EntityAlias[],
): BudEntityGate {
  const byNormalized = new Map<string, EntityAlias[]>();
  for (const row of approvedAliases) {
    if (row.status !== "approved") continue;
    const list = byNormalized.get(row.aliasNormalized) ?? [];
    list.push(row);
    byNormalized.set(row.aliasNormalized, list);
  }
  const byId = new Map(entities.map((e) => [e.id, e]));

  return {
    entityById: (id) => byId.get(id),
    resolve(alias: string): ResolveResult {
      const raw = alias?.trim();
      if (!raw) throw new Error("alias is required.");
      const n = normalizeAlias(raw);

      const direct = canonicalHit(entities, raw);
      if (direct) {
        return {
          kind: "approved",
          canonicalEntityId: direct.id,
          alias: {
            id: `canonical:${direct.id}`,
            workspaceId: direct.workspaceId,
            canonicalEntityId: direct.id,
            alias: raw,
            aliasNormalized: n,
            sourceSystem: "bud",
            status: "approved",
            createdAt: direct.createdAt,
            updatedAt: direct.updatedAt,
            proposedBy: "system",
            approvedBy: "system",
            approvedAt: direct.createdAt,
            notes: "Direct canonical registry hit (not an alias row).",
          },
        };
      }

      const hits = byNormalized.get(n) ?? [];
      if (hits.length === 0) return { kind: "unmapped", alias: raw };
      if (hits.length > 1) return { kind: "ambiguous", alias: raw, candidates: hits };
      return {
        kind: "approved",
        canonicalEntityId: hits[0].canonicalEntityId,
        alias: hits[0],
      };
    },
  };
}

export async function buildBudEntityGate(
  adapter: StorageAdapter,
  workspaceId: string,
): Promise<BudEntityGate> {
  const aliasSvc = getEntityAliasService(adapter, workspaceId);
  const bud = getBudService(adapter, workspaceId);
  const [approved, entities] = await Promise.all([
    aliasSvc.listAliases({ status: "approved" }),
    bud.listEntities(),
  ]);
  return buildGateFromSnapshot(entities, approved);
}

/**
 * Map approved Bud aliases onto CDM entityAliases, overriding import-link aliases
 * for the same source code (C2-3 precedence).
 */
export function mergeBudAliasesOverCdmLinks(
  cdmEntityAliases: Record<string, string[]>,
  approvedAliases: EntityAlias[],
): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const [masterId, aliases] of Object.entries(cdmEntityAliases)) {
    out[masterId] = [...aliases];
  }

  // Remove any CDM-link alias string that Bud also claims (any canonical).
  const budClaimed = new Set(
    approvedAliases.filter((r) => r.status === "approved").map((r) => r.aliasNormalized),
  );
  for (const masterId of Object.keys(out)) {
    out[masterId] = out[masterId].filter((alias) => !budClaimed.has(normalizeAlias(alias)));
    if (out[masterId].length === 0) delete out[masterId];
  }

  // Attach Bud-approved aliases under their canonical entity id.
  for (const row of approvedAliases) {
    if (row.status !== "approved") continue;
    const list = out[row.canonicalEntityId] ?? [];
    if (!list.some((a) => normalizeAlias(a) === row.aliasNormalized)) {
      list.push(row.alias);
    }
    out[row.canonicalEntityId] = list;
  }

  return out;
}

export function entityDisplayFromResolve(
  raw: string,
  result: ResolveResult,
  gate: BudEntityGate,
): EntityDisplay {
  if (result.kind === "unmapped") {
    return { raw, status: "unmapped" };
  }
  if (result.kind === "ambiguous") {
    return { raw, status: "ambiguous" };
  }
  const entity = gate.entityById(result.canonicalEntityId);
  return {
    raw,
    status: "mapped",
    canonicalEntityId: result.canonicalEntityId,
    canonicalCode: entity?.code,
    canonicalName: entity?.name,
  };
}

export async function labelEntityIds(
  adapter: StorageAdapter,
  workspaceId: string,
  entityIds: Iterable<string>,
): Promise<Map<string, EntityDisplay>> {
  const gate = await buildBudEntityGate(adapter, workspaceId);
  const out = new Map<string, EntityDisplay>();
  for (const raw of entityIds) {
    if (!raw?.trim() || out.has(raw)) continue;
    const result = gate.resolve(raw);
    out.set(raw, entityDisplayFromResolve(raw, result, gate));
  }
  return out;
}
