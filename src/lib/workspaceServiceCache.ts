/**
 * FND-01 — Workspace-safe service cache.
 * Avoids first-workspace-wins sticky singletons when the same factory
 * is called with different workspace ids (or a different adapter).
 */

export type WorkspaceServiceFactory<TAdapter, TService> = (
  adapter: TAdapter,
  workspaceId: string,
) => TService;

export function createWorkspaceServiceCache<TAdapter, TService>(
  create: WorkspaceServiceFactory<TAdapter, TService>,
) {
  const cache = new Map<string, { adapter: TAdapter; service: TService }>();

  function requireWorkspaceId(workspaceId: string): string {
    const id = workspaceId?.trim();
    if (!id) throw new Error("workspaceId is required.");
    return id;
  }

  function cacheKey(adapter: TAdapter, workspaceId: string): string {
    // Adapter identity matters when tests swap MemoryAdapter instances.
    return `${workspaceId}::${adapterIdentity(adapter)}`;
  }

  function get(adapter: TAdapter, workspaceId: string): TService {
    const ws = requireWorkspaceId(workspaceId);
    const key = cacheKey(adapter, ws);
    const hit = cache.get(key);
    if (hit && hit.adapter === adapter) return hit.service;
    const service = create(adapter, ws);
    cache.set(key, { adapter, service });
    return service;
  }

  /** Test helper — drop cached instances between cases. */
  function clear(): void {
    cache.clear();
  }

  return { get, clear };
}

function adapterIdentity(adapter: unknown): string {
  if (adapter && typeof adapter === "object") {
    const kind = (adapter as { kind?: string }).kind;
    if (kind) return `${kind}:${objectId(adapter)}`;
  }
  return objectId(adapter);
}

const objectIds = new WeakMap<object, string>();
let nextId = 0;

function objectId(value: unknown): string {
  if (value && typeof value === "object") {
    const obj = value as object;
    let id = objectIds.get(obj);
    if (!id) {
      id = `a${++nextId}`;
      objectIds.set(obj, id);
    }
    return id;
  }
  return String(value);
}
