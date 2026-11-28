import { useCallback, useEffect, useState } from "react";
import { IndexedDbAdapter } from "../integrations/service/storage.ts";
import { OpsService } from "./opsService.ts";
import type {
  MaintRequest, WorkOrder, PmSchedule, FacilityAsset,
  Vendor, VendorCategory, VendorStatus, OpsId,
  VendorContract, PurchaseRequisition, Quotation,
  PurchaseOrder, GoodsReceipt, OpsCost,
} from "./types.ts";

const WORKSPACE = "meridian-ventures";

// ── ros.vendors → Vendor seeder ───────────────────────────────────────────────
// Runs once on first page load when IndexedDB ops_vendors is empty.
// Requires Migration 006 (anon SELECT on ros tables).

type RosVendorRow = {
  id: string; workspace_id: string; name: string; category: string;
  phone: string | null; email: string | null; status: string; created_at: string | null;
};

const ROS_CAT: Record<string, VendorCategory> = {
  HVAC: "HVAC", Plumbing: "Plumbing", Electrical: "Electrical",
  Civil: "Civil", Painting: "Civil", Cleaning: "Cleaning",
  Security: "Security",
};

function rosVendorToOps(v: RosVendorRow): Vendor {
  const now = v.created_at ?? new Date().toISOString();
  return {
    id: v.id as OpsId,
    workspaceId: WORKSPACE,
    vendorCode: v.id,
    companyName: v.name,
    country: "India",
    categories: [ROS_CAT[v.category] ?? "General Supplies"],
    contactPerson: "",
    phone: v.phone ?? "",
    email: v.email ?? "",
    address: "",
    paymentTermsDays: 30,
    rating: 4,
    status: (v.status === "Active" ? "Active" : "Inactive") as VendorStatus,
    audit: { createdBy: "system", createdAt: now, updatedAt: now },
  };
}

let _seedPromise: Promise<void> | null = null;

async function doSeedVendors(db: IndexedDbAdapter): Promise<void> {
  const url = import.meta.env.VITE_SUPABASE_URL;
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY;
  if (!url || !key) return;

  const existing = await db.getByIndex<Vendor>("ops_vendors", "workspaceId", WORKSPACE);
  if (existing.length > 0) return;

  const { createClient } = await import("@supabase/supabase-js");
  const { data } = await createClient(url, key)
    .schema("ros").from("vendors")
    .select("*").eq("workspace_id", WORKSPACE);

  if (data?.length) {
    await db.putMany("ops_vendors", (data as RosVendorRow[]).map(rosVendorToOps));
  }
}

function seedVendors(): Promise<void> {
  if (_seedPromise) return _seedPromise;
  _seedPromise = doSeedVendors(getDb()).catch(() => { /* anon RLS not yet applied */ });
  return _seedPromise;
}

let _db: IndexedDbAdapter | null = null;
function getDb(): IndexedDbAdapter {
  if (!_db) _db = new IndexedDbAdapter();
  return _db;
}

let _svc: OpsService | null = null;
export function opsService(): OpsService {
  if (!_svc) _svc = new OpsService(getDb(), WORKSPACE);
  return _svc;
}

type LoadState<T> = { data: T; loading: boolean; error: string | null };

function useOpsCollection<T>(load: () => Promise<T[]>, deps: unknown[] = []) {
  const [state, setState] = useState<LoadState<T[]>>({ data: [], loading: true, error: null });

  const refresh = useCallback(async () => {
    setState((s) => ({ ...s, loading: true, error: null }));
    try {
      const data = await load();
      setState({ data, loading: false, error: null });
    } catch (e) {
      setState({ data: [], loading: false, error: String(e) });
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  useEffect(() => { void refresh(); }, [refresh]);
  return { ...state, refresh };
}

export function useRequests() {
  const svc = opsService();
  return useOpsCollection<MaintRequest>(() => svc.listRequests());
}

export function useWorkOrders() {
  const svc = opsService();
  return useOpsCollection<WorkOrder>(() => svc.listWorkOrders());
}

export function usePmSchedules() {
  const svc = opsService();
  return useOpsCollection<PmSchedule>(() => svc.listPmSchedules());
}

export function useAssets() {
  const svc = opsService();
  return useOpsCollection<FacilityAsset>(() => svc.listAssets());
}

export function useVendors() {
  const svc = opsService();
  return useOpsCollection<Vendor>(async () => {
    await seedVendors();
    return svc.listVendors();
  });
}

export function useContracts() {
  const svc = opsService();
  return useOpsCollection<VendorContract>(() => svc.listContracts());
}

export function useRequisitions() {
  const svc = opsService();
  return useOpsCollection<PurchaseRequisition>(() => svc.listRequisitions());
}

export function useQuotations(prId?: string) {
  const svc = opsService();
  return useOpsCollection<Quotation>(() => svc.listQuotations(prId), [prId]);
}

export function usePurchaseOrders() {
  const svc = opsService();
  return useOpsCollection<PurchaseOrder>(() => svc.listPurchaseOrders());
}

export function useGoodsReceipts(poId?: string) {
  const svc = opsService();
  return useOpsCollection<GoodsReceipt>(() => svc.listGoodsReceipts(poId), [poId]);
}

export function useCosts(propertyId?: string) {
  const svc = opsService();
  return useOpsCollection<OpsCost>(() => svc.listCosts(propertyId), [propertyId]);
}

export function useOpsDashboard() {
  const [summary, setSummary] = useState<Awaited<ReturnType<OpsService["getDashboardSummary"]>> | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const s = await opsService().getDashboardSummary();
      setSummary(s);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);
  return { summary, loading, refresh };
}
