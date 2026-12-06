import "server-only";
import { supabaseAdmin } from "./supabase-admin";
import { AUDIO_BUCKET } from "./env";

/** Returns a short-lived signed URL for a private audio object. Default 120 seconds. */
export async function signAudio(path: string, expiresIn = 120): Promise<string | null> {
  const clean = path.replace(/^\/+/, "");
  if (!clean || clean.includes("..")) return null;
  const { data, error } = await supabaseAdmin().storage.from(AUDIO_BUCKET).createSignedUrl(clean, expiresIn);
  return error ? null : data.signedUrl;
}
export async function signAudioMany(paths: string[], expiresIn = 120): Promise<Record<string, string>> {
  const valid = paths.map((p) => p.replace(/^\/+/, "")).filter((p) => p && !p.includes(".."));
  if (!valid.length) return {};
  const { data } = await supabaseAdmin().storage.from(AUDIO_BUCKET).createSignedUrls(valid, expiresIn);
  const out: Record<string, string> = {};
  (data ?? []).forEach((d) => { if (d.path && d.signedUrl) out[d.path] = d.signedUrl; });
  return out;
}
