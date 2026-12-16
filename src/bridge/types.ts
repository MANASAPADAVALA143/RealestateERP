/** FND-05 — AR→GL bridge types (G1). */

export type LedgerMode = "ops-ledger" | "import-ledger";

export type BridgeLinkStatus = "posted" | "needs_repair";

export type BridgeActorKind = "human" | "agent";

export interface BridgeActor {
  kind: BridgeActorKind;
  name: string;
}

export interface BridgeSettings {
  id: string; // bridge:{workspaceId}
  workspaceId: string;
  /** Default false — bridge OFF. */
  enabled: boolean;
  updatedAt: string;
  updatedBy?: string;
}

export interface BridgeEntityMode {
  id: string; // {workspaceId}:mode:{canonicalEntityId}
  workspaceId: string;
  canonicalEntityId: string;
  mode: LedgerMode;
  updatedAt: string;
  updatedBy: string;
}

export interface BridgeAccountMap {
  id: string; // {workspaceId}:map:{arKey}
  workspaceId: string;
  /** AccountKey or `bank:{code}`. */
  arKey: string;
  finAccountCode: string;
  approvedBy: string;
  approvedAt: string;
  updatedAt: string;
}

export interface BridgeLink {
  id: string; // {workspaceId}:link:{arJournalId}
  workspaceId: string;
  arJournalId: string;
  finJournalId?: string;
  status: BridgeLinkStatus;
  lineHash: string;
  canonicalEntityId: string;
  approvedBy: string;
  approvedAt: string;
  postedAt?: string;
  reversesArJournalId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface BridgePreviewLine {
  arKey: string;
  arAccountCode: string;
  finAccountCode: string;
  finAccountName: string;
  debit: number;
  credit: number;
  propertyId?: string;
  description: string;
}

export interface BridgeDryRun {
  arJournalId: string;
  arJournalNumber: string;
  date: string;
  canonicalEntityId: string;
  balanced: boolean;
  totalDebit: number;
  totalCredit: number;
  lines: BridgePreviewLine[];
  blockReason?: string;
}

export interface BridgeCandidate {
  arJournalId: string;
  arJournalNumber: string;
  date: string;
  entityId: string;
  description: string;
  sourceType: string;
  linkStatus?: BridgeLinkStatus;
  finJournalId?: string;
  blockReason?: string;
}
