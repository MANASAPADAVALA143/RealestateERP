/**
 * Test helper: ensure Meridian Bud entities exist (id = code).
 * Product seed lives in `BudService.seedDefaultEntities` / `defaultLegalEntities`
 * (FND-03d). This helper remains for suites that need Meridian rows without a
 * full product seed, or with optional external-looking aliases.
 */
import { BudService } from "../../src/bud/budService.ts";
import { MERIDIAN_DEFAULT_ENTITIES } from "../../src/bud/defaultLegalEntities.ts";
import { getEntityAliasService } from "../../src/bud/entityAliasService.ts";
import type { StorageAdapter } from "../../src/integrations/service/storage.ts";

export async function seedMeridianBudEntities(
  adapter: StorageAdapter,
  workspaceId: string,
  options?: { approveSelfAliases?: boolean },
): Promise<void> {
  const bud = new BudService(adapter, workspaceId);
  for (const entity of MERIDIAN_DEFAULT_ENTITIES) {
    await bud.upsertEntity({ ...entity });
  }

  if (options?.approveSelfAliases) {
    const aliases = getEntityAliasService(adapter, workspaceId);
    for (const entity of MERIDIAN_DEFAULT_ENTITIES) {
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
