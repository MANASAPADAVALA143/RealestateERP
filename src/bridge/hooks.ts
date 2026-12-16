import { getAdapter, DEFAULT_WORKSPACE } from "../lib/serviceAdapter.ts";
import { getIntegrationService } from "../integrations/ui/hooks.ts";
import { BridgeService } from "./bridgeService.ts";

export function bridgeService(workspaceId = DEFAULT_WORKSPACE): BridgeService {
  const integration = getIntegrationService();
  return new BridgeService(integration.storage, getAdapter(), workspaceId);
}
