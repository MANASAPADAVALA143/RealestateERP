/** FND-03a — workspace-scoped legal-entity alias registry types. */

export type EntityAliasStatus = "proposed" | "approved" | "rejected";

export type EntityAliasSourceSystem =
  | "bud"
  | "ar"
  | "ros"
  | "cdm"
  | "excel"
  | "yardi"
  | "qbo"
  | "other";

export interface EntityAlias {
  id: string;
  workspaceId: string;
  canonicalEntityId: string;
  alias: string;
  /** Uppercased trimmed form used for uniqueness / resolve. */
  aliasNormalized: string;
  sourceSystem: EntityAliasSourceSystem;
  status: EntityAliasStatus;
  notes?: string;
  createdAt: string;
  updatedAt: string;
  proposedBy: string;
  approvedBy?: string;
  approvedAt?: string;
  rejectedBy?: string;
  rejectedAt?: string;
  rejectionReason?: string;
}

export interface ProposeAliasInput {
  canonicalEntityId: string;
  alias: string;
  sourceSystem: EntityAliasSourceSystem;
  proposedBy: string;
  notes?: string;
}

export type ResolveResult =
  | { kind: "approved"; canonicalEntityId: string; alias: EntityAlias }
  | { kind: "unmapped"; alias: string }
  | { kind: "ambiguous"; alias: string; candidates: EntityAlias[] };

export interface UnmappedScanSource {
  sourceSystem: EntityAliasSourceSystem;
  /** Raw entity identifiers found in source records (not rewritten). */
  entityIds: string[];
}

export interface UnmappedRow {
  alias: string;
  aliasNormalized: string;
  sourceSystem: EntityAliasSourceSystem;
  occurrences: number;
  reason: "not_in_registry" | "alias_not_approved";
}
