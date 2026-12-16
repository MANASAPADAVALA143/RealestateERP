export type ArStoreName = "ar_tenants" | "ar_leases" | "ar_invoices" | "ar_payments" | "ar_credit_notes" | "ar_deposits" | "ar_journals" | "ar_followups" | "ar_disputes" | "ar_settings";

export type OpsStoreName =
  | "ops_requests" | "ops_work_orders" | "ops_pm_schedules" | "ops_pm_completions"
  | "ops_assets" | "ops_vendors" | "ops_contracts"
  | "ops_requisitions" | "ops_quotations" | "ops_purchase_orders" | "ops_grn"
  | "ops_costs";

export type FinStoreName =
  | "fin_accounts" | "fin_periods" | "fin_journals"
  | "fin_vendor_invoices" | "fin_ap_payments"
  | "fin_bank_accounts" | "fin_bank_statements" | "fin_bank_reconciliations";

export type AlertStoreName = "alerts";

export type BudStoreName =
  | "entities"
  | "entity_aliases"
  | "bud_budgets"
  | "bud_budget_lines"
  | "bud_forecasts"
  | "bud_forecast_lines"
  | "bud_ic_transactions"
  | "bud_ic_eliminations";

/** FND-05 — AR→GL bridge stores (IndexedDB / memory only). */
export type BridgeStoreName =
  | "bridge_settings"
  | "bridge_entity_modes"
  | "bridge_account_maps"
  | "bridge_links";

export type StoreName = "jobs" | "files" | "records" | "templates" | "links" | "recon" | "audit" | "publications" | "settings" | "connections" | ArStoreName | OpsStoreName | FinStoreName | AlertStoreName | BudStoreName | BridgeStoreName;

export type IndexName = "jobId" | "tenantId" | "workspaceId";

export const AR_STORES: ArStoreName[] = ["ar_tenants", "ar_leases", "ar_invoices", "ar_payments", "ar_credit_notes", "ar_deposits", "ar_journals", "ar_followups", "ar_disputes", "ar_settings"];

export const OPS_STORES: OpsStoreName[] = [
  "ops_requests", "ops_work_orders", "ops_pm_schedules", "ops_pm_completions",
  "ops_assets", "ops_vendors", "ops_contracts",
  "ops_requisitions", "ops_quotations", "ops_purchase_orders", "ops_grn",
  "ops_costs",
];

export const FIN_STORES: FinStoreName[] = [
  "fin_accounts", "fin_periods", "fin_journals",
  "fin_vendor_invoices", "fin_ap_payments",
  "fin_bank_accounts", "fin_bank_statements", "fin_bank_reconciliations",
];

export const ALERT_STORES: AlertStoreName[] = ["alerts"];

export const BUD_STORES: BudStoreName[] = [
  "entities",
  "entity_aliases",
  "bud_budgets",
  "bud_budget_lines",
  "bud_forecasts",
  "bud_forecast_lines",
  "bud_ic_transactions",
  "bud_ic_eliminations",
];

export const BRIDGE_STORES: BridgeStoreName[] = [
  "bridge_settings",
  "bridge_entity_modes",
  "bridge_account_maps",
  "bridge_links",
];

export interface StorageAdapter {
  readonly kind: "indexeddb" | "memory" | "server";
  readonly label: string;
  put<T extends { id: string }>(store: StoreName, value: T): Promise<void>;
  putMany<T extends { id: string }>(store: StoreName, values: T[]): Promise<void>;
  get<T>(store: StoreName, id: string): Promise<T | undefined>;
  getAll<T>(store: StoreName): Promise<T[]>;
  getByIndex<T>(store: StoreName, index: IndexName, value: string): Promise<T[]>;
  delete(store: StoreName, id: string): Promise<void>;
}

export class MemoryAdapter implements StorageAdapter {
  readonly kind = "memory" as const;
  readonly label = "In-memory store (tests only — not persisted)";
  private data = new Map<StoreName, Map<string, unknown>>();

  private table(store: StoreName): Map<string, unknown> {
    let table = this.data.get(store);
    if (!table) {
      table = new Map();
      this.data.set(store, table);
    }
    return table;
  }

  async put<T extends { id: string }>(store: StoreName, value: T): Promise<void> {
    this.table(store).set(value.id, structuredClone(value));
  }

  async putMany<T extends { id: string }>(store: StoreName, values: T[]): Promise<void> {
    for (const value of values) this.table(store).set(value.id, structuredClone(value));
  }

  async get<T>(store: StoreName, id: string): Promise<T | undefined> {
    const value = this.table(store).get(id);
    return value === undefined ? undefined : (structuredClone(value) as T);
  }

  async getAll<T>(store: StoreName): Promise<T[]> {
    return [...this.table(store).values()].map((value) => structuredClone(value) as T);
  }

  async getByIndex<T>(store: StoreName, index: IndexName, value: string): Promise<T[]> {
    return (await this.getAll<Record<string, unknown>>(store)).filter((item) => item[index] === value) as T[];
  }

  async delete(store: StoreName, id: string): Promise<void> {
    this.table(store).delete(id);
  }
}

const STORES: StoreName[] = ["jobs", "files", "records", "templates", "links", "recon", "audit", "publications", "settings", "connections", ...AR_STORES, ...OPS_STORES, ...FIN_STORES, ...ALERT_STORES, ...BUD_STORES, ...BRIDGE_STORES];

export class IndexedDbAdapter implements StorageAdapter {
  readonly kind = "indexeddb" as const;
  readonly label = "This browser (IndexedDB). Data stays on this device; a server database is not configured.";
  private db: Promise<IDBDatabase>;

  constructor(name = "estatecfo-integrations") {
    this.db = new Promise((resolve, reject) => {
      // v10: FND-05 — AR→GL bridge settings / modes / maps / links
      const request = indexedDB.open(name, 10);
      request.onupgradeneeded = () => {
        const db = request.result;
        for (const store of STORES) {
          if (db.objectStoreNames.contains(store)) continue;
          const os = db.createObjectStore(store, { keyPath: "id" });
          if ((AR_STORES as StoreName[]).includes(store) || (OPS_STORES as StoreName[]).includes(store) || (FIN_STORES as StoreName[]).includes(store) || (ALERT_STORES as StoreName[]).includes(store) || (BUD_STORES as StoreName[]).includes(store) || (BRIDGE_STORES as StoreName[]).includes(store)) {
            os.createIndex("workspaceId", "workspaceId", { unique: false });
            continue;
          }
          if (store !== "settings") os.createIndex("tenantId", "tenantId", { unique: false });
          if (store === "records" || store === "files") os.createIndex("jobId", "jobId", { unique: false });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  private async tx(store: StoreName, mode: IDBTransactionMode): Promise<IDBObjectStore> {
    return (await this.db).transaction(store, mode).objectStore(store);
  }

  private wrap<T>(request: IDBRequest<T>): Promise<T> {
    return new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  async put<T extends { id: string }>(store: StoreName, value: T): Promise<void> {
    await this.wrap((await this.tx(store, "readwrite")).put(value));
  }

  async putMany<T extends { id: string }>(store: StoreName, values: T[]): Promise<void> {
    if (values.length === 0) return;
    const db = await this.db;
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(store, "readwrite");
      const os = transaction.objectStore(store);
      for (const value of values) os.put(value);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
  }

  async get<T>(store: StoreName, id: string): Promise<T | undefined> {
    return (await this.wrap((await this.tx(store, "readonly")).get(id))) as T | undefined;
  }

  async getAll<T>(store: StoreName): Promise<T[]> {
    return (await this.wrap((await this.tx(store, "readonly")).getAll())) as T[];
  }

  async getByIndex<T>(store: StoreName, index: IndexName, value: string): Promise<T[]> {
    const os = await this.tx(store, "readonly");
    return (await this.wrap(os.index(index).getAll(value))) as T[];
  }

  async delete(store: StoreName, id: string): Promise<void> {
    await this.wrap((await this.tx(store, "readwrite")).delete(id));
  }
}

// ─── Supabase Adapter ─────────────────────────────────────────────────────────

const INDEX_COL: Record<IndexName, string> = {
  workspaceId: "workspace_id",
  tenantId: "tenant_id",
  jobId: "job_id",
};

export class SupabaseAdapter implements StorageAdapter {
  readonly kind = "server" as const;
  readonly label = "Supabase (cloud database — shared across devices)";
  private client: import("@supabase/supabase-js").SupabaseClient;

  constructor(client: import("@supabase/supabase-js").SupabaseClient) {
    this.client = client;
  }

  async put<T extends { id: string }>(store: StoreName, value: T): Promise<void> {
    const col = INDEX_COL.workspaceId;
    const workspaceId = (value as Record<string, unknown>)["workspaceId"] as string | undefined;
    const tenantId   = (value as Record<string, unknown>)["tenantId"]   as string | undefined;
    const jobId      = (value as Record<string, unknown>)["jobId"]      as string | undefined;

    const { error } = await this.client
      .from("estatecfo_records")
      .upsert({
        store_name:   store,
        id:           value.id,
        workspace_id: workspaceId ?? null,
        tenant_id:    tenantId   ?? null,
        job_id:       jobId      ?? null,
        data:         value,
      }, { onConflict: "store_name,id" });

    if (error) throw new Error(`SupabaseAdapter.put(${store}): ${error.message}`);
    void col;
  }

  async putMany<T extends { id: string }>(store: StoreName, values: T[]): Promise<void> {
    if (values.length === 0) return;
    for (const v of values) await this.put(store, v);
  }

  async get<T>(store: StoreName, id: string): Promise<T | undefined> {
    const { data, error } = await this.client
      .from("estatecfo_records")
      .select("data")
      .eq("store_name", store)
      .eq("id", id)
      .maybeSingle();

    if (error) throw new Error(`SupabaseAdapter.get(${store}): ${error.message}`);
    return data ? (data.data as T) : undefined;
  }

  async getAll<T>(store: StoreName): Promise<T[]> {
    const { data, error } = await this.client
      .from("estatecfo_records")
      .select("data")
      .eq("store_name", store);

    if (error) throw new Error(`SupabaseAdapter.getAll(${store}): ${error.message}`);
    return (data ?? []).map((r) => r.data as T);
  }

  async getByIndex<T>(store: StoreName, index: IndexName, value: string): Promise<T[]> {
    const col = INDEX_COL[index];
    const { data, error } = await this.client
      .from("estatecfo_records")
      .select("data")
      .eq("store_name", store)
      .eq(col, value);

    if (error) throw new Error(`SupabaseAdapter.getByIndex(${store},${index}): ${error.message}`);
    return (data ?? []).map((r) => r.data as T);
  }

  async delete(store: StoreName, id: string): Promise<void> {
    const { error } = await this.client
      .from("estatecfo_records")
      .delete()
      .eq("store_name", store)
      .eq("id", id);

    if (error) throw new Error(`SupabaseAdapter.delete(${store}): ${error.message}`);
  }
}

// ─── createStorageAdapter factory ─────────────────────────────────────────────
// Pass the supabase client from src/lib/supabase.ts when available.
// Falls back to IndexedDbAdapter so local dev / tests keep working.
//
// Usage in app entry:
//   import { supabase } from "../../lib/supabase.ts";
//   const adapter = createStorageAdapter(supabase);

export function createStorageAdapter(
  supabaseClient?: import("@supabase/supabase-js").SupabaseClient,
): StorageAdapter {
  if (supabaseClient) return new SupabaseAdapter(supabaseClient);
  return new IndexedDbAdapter();
}
