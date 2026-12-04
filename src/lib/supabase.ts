import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { isSupabaseConfigured } from "./demoMode.ts";

const url = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim();
const key = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim();

/**
 * Real client when env is configured; otherwise an inert local-demo client
 * so the SPA can boot for Car Rental OS customer demonstrations without Supabase.
 */
export const supabase: SupabaseClient = isSupabaseConfigured()
  ? createClient(url!, key!, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
      },
    })
  : createClient(url || "https://demo-local.supabase.co", key || "demo-local-anon-key", {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });
