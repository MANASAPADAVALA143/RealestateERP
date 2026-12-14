/**
 * Test-only Meridian Bud entities so CDM acceptance fixtures that use MHLP/BRL/…
 * can pass the FND-03c2 Bud entity gate. Not a product seed (FND-03d remains deferred).
 */
import { BudService } from "../../src/bud/budService.ts";
import { getEntityAliasService } from "../../src/bud/entityAliasService.ts";
import { baseEntities } from "../../src/integrations/service/master.ts";
import type { StorageAdapter } from "../../src/integrations/service/storage.ts";
import type { EntityType } from "../../src/bud/types.ts";

export async function seedMeridianBudEntities(
  adapter: StorageAdapter,
  workspaceId: string,
  options?: { approveSelfAliases?: boolean },
): Promise<void> {
  const bud = new BudService(adapter, workspaceId);
  for (const entity of baseEntities) {
    await bud.upsertEntity({
      id: entity.id,
      code: entity.id,
      name: entity.name,
      type: "Partnership" as EntityType,
      currency: "USD",
      country: "United States",
      fiscalYearStartMonth: 1,
      isHoldingCompany: entity.id === "MHLP",
      status: "Active",
    });
  }

  if (options?.approveSelfAliases) {
    const aliases = getEntityAliasService(adapter, workspaceId);
    for (const entity of baseEntities) {
      const proposed = await aliases.proposeAlias({
        canonicalEntityId: entity.id,
        alias: `${entity.id}-EXT`,
        sourceSystem: "cdm",
        proposedBy: "test",
      });
      await aliases.approveAlias(proposed.id, "controller");
    }
  }
}
