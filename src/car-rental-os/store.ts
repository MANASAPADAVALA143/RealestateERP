import { createSeedSnapshot } from "./data";
import { buildSettlementDraft, currentPeriod } from "./calc";
import type {
  CarRentalStoreSnapshot,
  OwnerRentAgreement,
  OwnerSettlement,
  Vehicle,
  VehicleExpense,
  VehicleIncomeEntry,
  VehicleOwner,
} from "./types";

const STORAGE_PREFIX = "car-rental-os:v1:";

type Listener = () => void;

function storageKey(workspaceId: string) {
  return `${STORAGE_PREFIX}${workspaceId}`;
}

function uid(prefix: string) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function load(workspaceId: string): CarRentalStoreSnapshot {
  if (typeof localStorage === "undefined") {
    return createSeedSnapshot(workspaceId);
  }
  try {
    const raw = localStorage.getItem(storageKey(workspaceId));
    if (!raw) {
      const seed = createSeedSnapshot(workspaceId);
      localStorage.setItem(storageKey(workspaceId), JSON.stringify(seed));
      return seed;
    }
    const parsed = JSON.parse(raw) as CarRentalStoreSnapshot;
    if (parsed?.version !== 1 || parsed.workspaceId !== workspaceId) {
      const seed = createSeedSnapshot(workspaceId);
      localStorage.setItem(storageKey(workspaceId), JSON.stringify(seed));
      return seed;
    }
    return parsed;
  } catch {
    return createSeedSnapshot(workspaceId);
  }
}

function save(snap: CarRentalStoreSnapshot) {
  if (typeof localStorage === "undefined") return;
  localStorage.setItem(storageKey(snap.workspaceId), JSON.stringify(snap));
}

/** In-browser store for Car Rental OS M1 — no production DB / AR ledger writes. */
export class CarRentalStore {
  private workspaceId: string;
  private snap: CarRentalStoreSnapshot;
  private listeners = new Set<Listener>();

  constructor(workspaceId: string) {
    this.workspaceId = workspaceId;
    this.snap = load(workspaceId);
  }

  subscribe(fn: Listener) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit() {
    save(this.snap);
    for (const fn of this.listeners) fn();
  }

  getSnapshot(): CarRentalStoreSnapshot {
    return this.snap;
  }

  resetToSeed() {
    this.snap = createSeedSnapshot(this.workspaceId);
    this.emit();
  }

  upsertOwner(input: Omit<VehicleOwner, "id" | "workspaceId" | "createdAt"> & { id?: string }) {
    const now = new Date().toISOString();
    if (input.id) {
      this.snap = {
        ...this.snap,
        owners: this.snap.owners.map((o) =>
          o.id === input.id ? { ...o, ...input, id: o.id, workspaceId: this.workspaceId } : o,
        ),
      };
    } else {
      const row: VehicleOwner = {
        ...input,
        id: uid("own"),
        workspaceId: this.workspaceId,
        createdAt: now,
      };
      this.snap = { ...this.snap, owners: [...this.snap.owners, row] };
    }
    this.emit();
  }

  upsertVehicle(input: Omit<Vehicle, "id" | "workspaceId" | "createdAt"> & { id?: string }) {
    const now = new Date().toISOString();
    if (input.id) {
      this.snap = {
        ...this.snap,
        vehicles: this.snap.vehicles.map((v) =>
          v.id === input.id ? { ...v, ...input, id: v.id, workspaceId: this.workspaceId } : v,
        ),
      };
    } else {
      const row: Vehicle = {
        ...input,
        id: uid("veh"),
        workspaceId: this.workspaceId,
        createdAt: now,
      };
      this.snap = { ...this.snap, vehicles: [...this.snap.vehicles, row] };
    }
    this.emit();
  }

  upsertAgreement(
    input: Omit<OwnerRentAgreement, "id" | "workspaceId" | "createdAt"> & { id?: string },
  ) {
    const now = new Date().toISOString();
    if (input.id) {
      this.snap = {
        ...this.snap,
        agreements: this.snap.agreements.map((a) =>
          a.id === input.id ? { ...a, ...input, id: a.id, workspaceId: this.workspaceId } : a,
        ),
      };
    } else {
      const row: OwnerRentAgreement = {
        ...input,
        id: uid("agr"),
        workspaceId: this.workspaceId,
        createdAt: now,
      };
      this.snap = { ...this.snap, agreements: [...this.snap.agreements, row] };
    }
    this.emit();
  }

  addExpense(input: Omit<VehicleExpense, "id" | "workspaceId" | "createdAt">) {
    const row: VehicleExpense = {
      ...input,
      id: uid("exp"),
      workspaceId: this.workspaceId,
      createdAt: new Date().toISOString(),
    };
    this.snap = { ...this.snap, expenses: [...this.snap.expenses, row] };
    this.emit();
  }

  addIncome(input: Omit<VehicleIncomeEntry, "id" | "workspaceId" | "createdAt">) {
    const row: VehicleIncomeEntry = {
      ...input,
      id: uid("inc"),
      workspaceId: this.workspaceId,
      createdAt: new Date().toISOString(),
    };
    this.snap = { ...this.snap, income: [...this.snap.income, row] };
    this.emit();
  }

  generateSettlementsForPeriod(period = currentPeriod()) {
    const created: OwnerSettlement[] = [];
    for (const agr of this.snap.agreements) {
      if (agr.status !== "Active") continue;
      const exists = this.snap.settlements.some(
        (s) => s.agreementId === agr.id && s.period === period && s.status !== "Cancelled",
      );
      if (exists) continue;
      const draft = buildSettlementDraft(this.workspaceId, agr, period);
      if (!draft) continue;
      const row: OwnerSettlement = { ...draft, id: uid("set") };
      created.push(row);
    }
    if (created.length) {
      this.snap = { ...this.snap, settlements: [...this.snap.settlements, ...created] };
      this.emit();
    }
    return created;
  }

  markSettlementPaid(id: string, paidOn = new Date().toISOString().slice(0, 10)) {
    this.snap = {
      ...this.snap,
      settlements: this.snap.settlements.map((s) =>
        s.id === id ? { ...s, status: "Paid", paidOn } : s,
      ),
    };
    this.emit();
  }
}

const caches = new Map<string, CarRentalStore>();

export function getCarRentalStore(workspaceId: string): CarRentalStore {
  let s = caches.get(workspaceId);
  if (!s) {
    s = new CarRentalStore(workspaceId);
    caches.set(workspaceId, s);
  }
  return s;
}

/** Test helper — bypass localStorage singleton. */
export function createMemoryCarRentalStore(workspaceId: string, seed?: CarRentalStoreSnapshot) {
  const store = new CarRentalStore(workspaceId);
  if (seed) {
    (store as unknown as { snap: CarRentalStoreSnapshot }).snap = seed;
  }
  return store;
}
