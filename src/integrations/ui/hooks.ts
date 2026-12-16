import { useEffect, useState, useSyncExternalStore } from "react";
import { isSupabaseConfigured } from "../../lib/demoMode.ts";
import { IntegrationService, type Tenant, type TenantSettings } from "../service/service.ts";
import { IndexedDbAdapter, MemoryAdapter } from "../service/storage.ts";
import { SupabaseAdapter } from "../service/supabaseAdapter.ts";

function createService(): IntegrationService {
  const url = import.meta.env.VITE_SUPABASE_URL;
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY;
  // Placeholder / demo env must stay on IndexedDB (H1). Real Supabase keeps the cloud AR adapter.
  if (isSupabaseConfigured() && url && key) return new IntegrationService(new SupabaseAdapter(url, key));
  if (typeof indexedDB === "undefined") return new IntegrationService(new MemoryAdapter());
  return new IntegrationService(new IndexedDbAdapter());
}

let _integrationService: IntegrationService | null = null;
export function getIntegrationService(): IntegrationService {
  if (!_integrationService) _integrationService = createService();
  return _integrationService;
}
// Lazy proxy so existing callers still work without change
export const integrationService: IntegrationService = new Proxy({} as IntegrationService, {
  get(_t, prop) {
    return (getIntegrationService() as unknown as Record<string, unknown>)[prop as string];
  },
});

export function useVersion(): number {
  return useSyncExternalStore(
    (listener) => integrationService.subscribe(listener),
    () => integrationService.getVersion(),
    () => integrationService.getVersion(),
  );
}

export function useAsync<T>(load: () => Promise<T>, deps: unknown[] = []): { data: T | undefined; error: string | null; loading: boolean } {
  const version = useVersion();
  const [state, setState] = useState<{ data: T | undefined; error: string | null; loading: boolean }>({ data: undefined, error: null, loading: true });
  useEffect(() => {
    let alive = true;
    setState((current) => ({ ...current, loading: true }));
    load()
      .then((data) => alive && setState({ data, error: null, loading: false }))
      .catch((error: unknown) => alive && setState({ data: undefined, error: error instanceof Error ? error.message : "Something went wrong.", loading: false }));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version, ...deps]);
  return state;
}

export interface WorkspaceState {
  tenantId: string;
  tenants: Tenant[];
  settings: TenantSettings;
}

export function useWorkspace(): WorkspaceState | undefined {
  return useAsync(async () => {
    const app = await integrationService.app();
    const settings = await integrationService.settings(app.currentTenant);
    return { tenantId: app.currentTenant, tenants: app.tenants, settings };
  }).data;
}

export function download(name: string, data: ArrayBuffer | string, type: string): void {
  const blob = new Blob([data], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
