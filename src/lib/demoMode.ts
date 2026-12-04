/**
 * Local / published customer-demo mode for Car Rental OS.
 * True when Vite is in DEV, or when Supabase env is missing / placeholder
 * (so a Cursor-published build can open without a real auth backend).
 */
const PLACEHOLDER_URLS = new Set([
  "https://your-project-ref.supabase.co",
  "https://demo-local.supabase.co",
]);

const PLACEHOLDER_KEYS = new Set(["PASTE_YOUR_PUBLISHABLE_KEY_HERE", "demo-local-anon-key"]);

export function isSupabaseConfigured(): boolean {
  const url = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim();
  const key = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim();
  if (!url || !key) return false;
  if (PLACEHOLDER_URLS.has(url)) return false;
  if (PLACEHOLDER_KEYS.has(key)) return false;
  if (url.includes("demo-local") || url.includes("your-project-ref")) return false;
  return true;
}

export function isLocalDemoMode(): boolean {
  return import.meta.env.DEV || !isSupabaseConfigured();
}
