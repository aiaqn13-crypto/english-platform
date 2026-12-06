export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
export const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
export const AUDIO_BUCKET = process.env.AUDIO_BUCKET ?? "audio";
export const SESSION_COOKIE = "ep_session";
export const SESSION_DAYS = 30;
export const SESSION_CACHE_MS = 15_000; // middleware cache: revocation takes effect within 15s max
