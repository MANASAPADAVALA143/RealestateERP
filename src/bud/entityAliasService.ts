/**
 * FND-03a — Workspace-scoped legal-entity alias registry.
 * Canonical identities remain Bud LegalEntity rows. No silent MHLP↔GNV mapping.
 */

import type { StorageAdapter } from "../integrations/service/storage.ts";
import { createWorkspaceServiceCache } from "../lib/workspaceServiceCache.ts";
import type { LegalEntity } from "./types.ts";
import type {
  EntityAlias,
  EntityAliasSourceSystem,
  EntityAliasStatus,
  ProposeAliasInput,
  ResolveResult,
  UnmappedRow,
  UnmappedScanSource,
} from "./entityAliasTypes.ts";

function uid(): string {
  return crypto.randomUUID();
}

function now(): string {
  return new Date().toISOString();
}

export function normalizeAlias(alias: string): string {
  return alias.trim().toUpperCase();
}

export class EntityAliasService {
  constructor(
    private readonly adapter: StorageAdapter,
    private readonly workspaceId: string,
  ) {}

  private ws = () => this.workspaceId;

  private async listAll(): Promise<EntityAlias[]> {
    return this.adapter.getByIndex<EntityAlias>("entity_aliases", "workspaceId", this.ws());
  }

  private async getCanonical(id: string): Promise<LegalEntity | undefined> {
    const row = await this.adapter.get<LegalEntity>("entities", id);
    if (!row || row.workspaceId !== this.ws()) return undefined;
    return row;
  }

  private async listCanonical(): Promise<LegalEntity[]> {
    return this.adapter.getByIndex<LegalEntity>("entities", "workspaceId", this.ws());
  }

  /** Bud id or code counts as already known in the canonical registry. */
  private canonicalHit(entities: LegalEntity[], raw: string): LegalEntity | undefined {
    const n = normalizeAlias(raw);
    return entities.find(
      (e) => normalizeAlias(e.id) === n || normalizeAlias(e.code) === n,
    );
  }

  async listAliases(filter?: {
    status?: EntityAliasStatus;
    sourceSystem?: EntityAliasSourceSystem;
    canonicalEntityId?: string;
  }): Promise<EntityAlias[]> {
    let rows = await this.listAll();
    if (filter?.status) rows = rows.filter((r) => r.status === filter.status);
    if (filter?.sourceSystem) rows = rows.filter((r) => r.sourceSystem === filter.sourceSystem);
    if (filter?.canonicalEntityId) {
      rows = rows.filter((r) => r.canonicalEntityId === filter.canonicalEntityId);
    }
    return rows.sort((a, b) => a.aliasNormalized.localeCompare(b.aliasNormalized));
  }

  async proposeAlias(input: ProposeAliasInput): Promise<EntityAlias> {
    const alias = input.alias?.trim();
    if (!alias) throw new Error("alias is required.");
    if (!input.canonicalEntityId?.trim()) throw new Error("canonicalEntityId is required.");
    if (!input.proposedBy?.trim()) throw new Error("proposedBy is required.");

    const canonical = await this.getCanonical(input.canonicalEntityId.trim());
    if (!canonical) {
      throw new Error(
        `Canonical legal entity "${input.canonicalEntityId}" not found in workspace.`,
      );
    }

    const aliasNormalized = normalizeAlias(alias);
    const active = (await this.listAll()).filter((r) => r.status !== "rejected");
    const dup = active.find((r) => r.aliasNormalized === aliasNormalized);
    if (dup) {
      throw new Error(
        `Alias "${alias}" already exists in this workspace (status=${dup.status}, id=${dup.id}).`,
      );
    }

    const t = now();
    const row: EntityAlias = {
      id: uid(),
      workspaceId: this.ws(),
      canonicalEntityId: canonical.id,
      alias,
      aliasNormalized,
      sourceSystem: input.sourceSystem,
      status: "proposed",
      notes: input.notes,
      createdAt: t,
      updatedAt: t,
      proposedBy: input.proposedBy.trim(),
    };
    await this.adapter.put("entity_aliases", row);
    return row;
  }

  async approveAlias(id: string, by: string): Promise<EntityAlias> {
    if (!by?.trim()) throw new Error("approver is required.");
    const existing = await this.adapter.get<EntityAlias>("entity_aliases", id);
    if (!existing || existing.workspaceId !== this.ws()) {
      throw new Error(`Alias "${id}" not found in workspace.`);
    }
    if (existing.status === "approved") return existing;
    if (existing.status === "rejected") {
      throw new Error(`Rejected alias "${id}" cannot be approved; propose a new alias.`);
    }

    // Re-check uniqueness among approved+proposed excluding self
    const clash = (await this.listAll()).find(
      (r) =>
        r.id !== id &&
        r.status !== "rejected" &&
        r.aliasNormalized === existing.aliasNormalized,
    );
    if (clash) {
      throw new Error(`Cannot approve: alias "${existing.alias}" conflicts with ${clash.id}.`);
    }

    const canonical = await this.getCanonical(existing.canonicalEntityId);
    if (!canonical) {
      throw new Error(
        `Cannot approve: canonical entity "${existing.canonicalEntityId}" missing in workspace.`,
      );
    }

    const t = now();
    const updated: EntityAlias = {
      ...existing,
      status: "approved",
      approvedBy: by.trim(),
      approvedAt: t,
      updatedAt: t,
    };
    await this.adapter.put("entity_aliases", updated);
    return updated;
  }

  async rejectAlias(id: string, by: string, reason?: string): Promise<EntityAlias> {
    if (!by?.trim()) throw new Error("rejector is required.");
    const existing = await this.adapter.get<EntityAlias>("entity_aliases", id);
    if (!existing || existing.workspaceId !== this.ws()) {
      throw new Error(`Alias "${id}" not found in workspace.`);
    }
    if (existing.status === "rejected") return existing;

    const t = now();
    const updated: EntityAlias = {
      ...existing,
      status: "rejected",
      rejectedBy: by.trim(),
      rejectedAt: t,
      rejectionReason: reason,
      updatedAt: t,
    };
    await this.adapter.put("entity_aliases", updated);
    return updated;
  }

  async resolve(alias: string, _sourceSystem?: EntityAliasSourceSystem): Promise<ResolveResult> {
    const raw = alias?.trim();
    if (!raw) throw new Error("alias is required.");
    const n = normalizeAlias(raw);

    // Canonical id/code is always resolvable without an alias row.
    const entities = await this.listCanonical();
    const direct = this.canonicalHit(entities, raw);
    if (direct) {
      return {
        kind: "approved",
        canonicalEntityId: direct.id,
        alias: {
          id: `canonical:${direct.id}`,
          workspaceId: this.ws(),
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

    const approved = (await this.listAll()).filter(
      (r) => r.status === "approved" && r.aliasNormalized === n,
    );
    if (approved.length === 0) return { kind: "unmapped", alias: raw };
    if (approved.length > 1) {
      return { kind: "ambiguous", alias: raw, candidates: approved };
    }
    return {
      kind: "approved",
      canonicalEntityId: approved[0].canonicalEntityId,
      alias: approved[0],
    };
  }

  /**
   * Report identifiers that are neither Bud canonical id/code nor an approved alias.
   * Does not rewrite source records.
   */
  async listUnmapped(from: UnmappedScanSource[]): Promise<UnmappedRow[]> {
    const entities = await this.listCanonical();
    const approved = (await this.listAll()).filter((r) => r.status === "approved");
    const approvedSet = new Set(approved.map((r) => r.aliasNormalized));

    const counts = new Map<string, UnmappedRow>();

    for (const source of from) {
      for (const raw of source.entityIds) {
        if (!raw?.trim()) continue;
        const n = normalizeAlias(raw);
        if (this.canonicalHit(entities, raw)) continue;
        if (approvedSet.has(n)) continue;

        const key = `${source.sourceSystem}::${n}`;
        const existing = counts.get(key);
        if (existing) {
          existing.occurrences += 1;
          continue;
        }
        counts.set(key, {
          alias: raw.trim(),
          aliasNormalized: n,
          sourceSystem: source.sourceSystem,
          occurrences: 1,
          reason: "not_in_registry",
        });
      }
    }

    return [...counts.values()].sort((a, b) =>
      a.aliasNormalized.localeCompare(b.aliasNormalized),
    );
  }
}

const aliasCache = createWorkspaceServiceCache<StorageAdapter, EntityAliasService>(
  (adapter, workspaceId) => new EntityAliasService(adapter, workspaceId),
);

export function getEntityAliasService(
  adapter: StorageAdapter,
  workspaceId: string,
): EntityAliasService {
  return aliasCache.get(adapter, workspaceId);
}

/** @internal test helper */
export function clearEntityAliasServiceCache(): void {
  aliasCache.clear();
}
