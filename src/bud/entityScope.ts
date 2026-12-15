/**
 * FND-03c3 — Expand analyst/metrics entity scope through Bud aliases.
 * Matching is display/filter only; does not rewrite stored entityId values.
 */

import { normalizeId } from "../integrations/engine/matching.ts";
import type { Scope } from "../integrations/engine/metrics.ts";
import type { BudEntityGate } from "./budEntityGate.ts";
import type { EntityAlias } from "./entityAliasTypes.ts";

/**
 * When the user scopes by an entity code/alias/canonical id, include every
 * identifier that Bud treats as the same legal entity so published CDM rows
 * stamped with source codes still appear under the canonical filter.
 */
export function expandEntityScope(
  scope: Scope,
  gate: BudEntityGate,
  approvedAliases: EntityAlias[] = [],
): Scope {
  if (!scope.entity?.trim()) return scope;

  const raw = scope.entity.trim();
  const matchIds = new Set<string>([normalizeId(raw)]);

  try {
    const resolved = gate.resolve(raw);
    if (resolved.kind === "approved") {
      const canonical = resolved.canonicalEntityId;
      matchIds.add(normalizeId(canonical));
      const entity = gate.entityById(canonical);
      if (entity) {
        matchIds.add(normalizeId(entity.id));
        matchIds.add(normalizeId(entity.code));
      }
      for (const alias of approvedAliases) {
        if (alias.status === "approved" && alias.canonicalEntityId === canonical) {
          matchIds.add(normalizeId(alias.alias));
        }
      }
      return {
        ...scope,
        entity: canonical,
        entityMatchIds: [...matchIds],
      };
    }
  } catch {
    // Keep raw filter if resolve fails.
  }

  return { ...scope, entityMatchIds: [...matchIds] };
}
