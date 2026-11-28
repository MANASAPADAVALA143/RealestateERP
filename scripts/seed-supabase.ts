#!/usr/bin/env node
// Seed Supabase with ROS demo data (properties, buildings, units, vendors).
// Run with: npx tsx scripts/seed-supabase.ts
//
// Requires VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env
// and the user to be authenticated (or use service key for server seeding).

import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

// Load .env manually (no Vite here)
function loadEnv() {
  try {
    const env = readFileSync(resolve(process.cwd(), ".env"), "utf8");
    for (const line of env.split("\n")) {
      const [k, ...v] = line.split("=");
      if (k && v.length) process.env[k.trim()] = v.join("=").trim();
    }
  } catch { /* .env not found */ }
}
loadEnv();

const url = process.env.VITE_SUPABASE_URL!;
const key = process.env.VITE_SUPABASE_ANON_KEY!;
if (!url || !key) {
  console.error("Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY");
  process.exit(1);
}

const supabase = createClient(url, key);
const WS = "meridian-ventures";

// ─── Seed data (mirrors src/rental-os/data.ts) ────────────────────────────────

const PROPERTIES = [
  { id: "PROP-001", workspaceId: WS, code: "PROP-001", name: "Greenview Residences",   category: "Residential",  entityId: "GNV-RE" },
  { id: "PROP-002", workspaceId: WS, code: "PROP-002", name: "Metro Commercial Hub",   category: "Commercial",   entityId: "GNV-PROP" },
  { id: "PROP-003", workspaceId: WS, code: "PROP-003", name: "Tech Park Alpha",         category: "Commercial",   entityId: "GNV-PROP" },
  { id: "PROP-004", workspaceId: WS, code: "PROP-004", name: "Lakeview Villas",         category: "Residential",  entityId: "GNV-RE" },
  { id: "PROP-005", workspaceId: WS, code: "PROP-005", name: "Industrial Logistics Hub", category: "Industrial",  entityId: "GNV-INFRA" },
];

const VENDORS = [
  { id: "VEN-001", workspaceId: WS, code: "VEN-001", name: "SwiftMaint Services",     category: "Maintenance",  status: "Active" },
  { id: "VEN-002", workspaceId: WS, code: "VEN-002", name: "CleanPro Facilities",     category: "Housekeeping", status: "Active" },
  { id: "VEN-003", workspaceId: WS, code: "VEN-003", name: "PowerGrid Electricals",   category: "Electrical",   status: "Active" },
  { id: "VEN-004", workspaceId: WS, code: "VEN-004", name: "AquaFix Plumbing",        category: "Plumbing",     status: "Active" },
  { id: "VEN-005", workspaceId: WS, code: "VEN-005", name: "SafeGuard Security",      category: "Security",     status: "Active" },
];

async function upsertRecords(store: string, records: Record<string, unknown>[]) {
  const rows = records.map((r) => ({
    store_name:   store,
    id:           r.id as string,
    workspace_id: WS,
    data:         r,
  }));

  const { error } = await supabase
    .from("estatecfo_records")
    .upsert(rows, { onConflict: "store_name,id" });

  if (error) throw new Error(`Seed ${store}: ${error.message}`);
  console.log(`  ✓ ${store}: ${records.length} records`);
}

async function main() {
  console.log("Seeding Supabase workspace:", WS);
  await upsertRecords("ros_properties", PROPERTIES);
  await upsertRecords("ops_vendors",    VENDORS);
  console.log("Seed complete.");
}

main().catch((e) => { console.error(e); process.exit(1); });
