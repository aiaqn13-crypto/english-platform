import "server-only";
import { supabaseAdmin } from "./supabase-admin";

const WINDOW_MIN = 15;
const MAX_FAILS = 8;

export async function logAttempt(a: { email: string; userId?: string | null; ip: string | null; fingerprint: string | null; ua: string | null; success: boolean; reason?: string }) {
  await supabaseAdmin().from("login_attempts").insert({
    email: a.email.toLowerCase(), user_id: a.userId ?? null, ip: a.ip, fingerprint: a.fingerprint, user_agent: a.ua, success: a.success, reason: a.reason ?? null,
  });
}

export async function isRateLimited(email: string, ip: string | null): Promise<boolean> {
  const db = supabaseAdmin();
  const since = new Date(Date.now() - WINDOW_MIN * 60e3).toISOString();
  const q1 = db.from("login_attempts").select("id", { count: "exact", head: true }).eq("email", email.toLowerCase()).eq("success", false).gte("created_at", since);
  const { count: c1 } = await q1;
  if ((c1 ?? 0) >= MAX_FAILS) return true;
  if (ip) {
    const { count: c2 } = await db.from("login_attempts").select("id", { count: "exact", head: true }).eq("ip", ip).eq("success", false).gte("created_at", since);
    if ((c2 ?? 0) >= MAX_FAILS * 3) return true;
  }
  return false;
}

export async function raiseAlert(userId: string | null, kind: string, details: Record<string, unknown>) {
  const db = supabaseAdmin();
  // de-duplicate: one open alert of the same kind per user per 6h
  if (userId) {
    const since = new Date(Date.now() - 6 * 3600e3).toISOString();
    const { count } = await db.from("security_alerts").select("id", { count: "exact", head: true })
      .eq("user_id", userId).eq("kind", kind).eq("resolved", false).gte("created_at", since);
    if ((count ?? 0) > 0) return;
  }
  await db.from("security_alerts").insert({ user_id: userId, kind, details });
}

/** Looks at the last 24h of attempts for this user and flags many IPs / many devices. */
export async function detectSuspicious(userId: string) {
  const since = new Date(Date.now() - 24 * 3600e3).toISOString();
  const { data } = await supabaseAdmin().from("login_attempts").select("ip, fingerprint").eq("user_id", userId).gte("created_at", since).limit(500);
  const ips = new Set((data ?? []).map((r) => r.ip).filter(Boolean));
  const fps = new Set((data ?? []).map((r) => r.fingerprint).filter(Boolean));
  if (ips.size >= 4) await raiseAlert(userId, "many_ips", { ips: [...ips].slice(0, 20), window: "24h" });
  if (fps.size >= 3) await raiseAlert(userId, "many_devices", { devices: fps.size, window: "24h" });
}
