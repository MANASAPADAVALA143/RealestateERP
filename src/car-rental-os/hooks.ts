import { useEffect, useState, useSyncExternalStore } from "react";
import { useAuth } from "@/lib/AuthContext.tsx";
import { getCarRentalStore } from "./store";
import type { CarRentalStoreSnapshot } from "./types";

export function useCarRentalWorkspaceId() {
  const { workspaceId } = useAuth();
  return workspaceId || "meridian-ventures";
}

export function useCarRentalStore() {
  const workspaceId = useCarRentalWorkspaceId();
  const store = getCarRentalStore(workspaceId);
  const snap = useSyncExternalStore(
    (cb) => store.subscribe(cb),
    () => store.getSnapshot(),
    () => store.getSnapshot(),
  );
  return { store, snap, workspaceId };
}

export function useCarRentalPeriod(initial?: string) {
  const [period, setPeriod] = useState(
    initial ??
      `${new Date().getUTCFullYear()}-${String(new Date().getUTCMonth() + 1).padStart(2, "0")}`,
  );
  useEffect(() => {
    /* keep controlled */
  }, []);
  return { period, setPeriod };
}

export type { CarRentalStoreSnapshot };
