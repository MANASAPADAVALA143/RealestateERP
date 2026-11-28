// Central adapter factory.
// Returns SupabaseAdapter in production (env vars set),
// IndexedDbAdapter in local/offline mode.

import { createStorageAdapter, type StorageAdapter } from "../integrations/service/storage.ts";

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

const isSupabaseConfigured =
  !!SUPABASE_URL &&
  !!SUPABASE_KEY &&
  SUPABASE_URL !== "https://your-project-ref.supabase.co" &&
  SUPABASE_KEY !== "PASTE_YOUR_PUBLISHABLE_KEY_HERE";

let _adapter: StorageAdapter | null = null;

export function getAdapter(): StorageAdapter {
  if (_adapter) return _adapter;

  if (isSupabaseConfigured) {
    // Dynamic import keeps Supabase client out of test bundles
    const { supabase } = await_supabase();
    _adapter = createStorageAdapter(supabase);
  } else {
    _adapter = createStorageAdapter();
  }
  return _adapter;
}

function await_supabase() {
  // The supabase singleton is already initialised at module load time.
  // We import synchronously here because this runs only in the browser.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return { supabase: (globalThis as Record<string, unknown>).__supabase_client } as {
    supabase: import("@supabase/supabase-js").SupabaseClient;
  };
}

// Called once from AuthContext after the client is created
export function registerSupabaseClient(
  client: import("@supabase/supabase-js").SupabaseClient,
) {
  if (isSupabaseConfigured) {
    _adapter = createStorageAdapter(client);
    (globalThis as Record<string, unknown>).__supabase_client = client;
  }
}

export const DEFAULT_WORKSPACE = "meridian-ventures";
