/** EXELYN deployment configuration, read once from Vite env. */
export const EXELYN_SUPABASE_URL = (
  import.meta.env.VITE_SUPABASE_URL ?? ""
).replace(/\/+$/, "");
export const EXELYN_SUPABASE_ANON_KEY =
  import.meta.env.VITE_SUPABASE_ANON_KEY ?? "";
export const EXELYN_BACKEND_URL = (
  import.meta.env.VITE_BACKEND_BASE_URL ?? ""
).replace(/\/+$/, "");
export const EXELYN_SESSION_API_KEY =
  import.meta.env.VITE_SESSION_API_KEY ?? "";

export const isSupabaseConfigured = Boolean(
  EXELYN_SUPABASE_URL && EXELYN_SUPABASE_ANON_KEY,
);
