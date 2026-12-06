import "server-only";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { supabaseAdmin } from "./supabase-admin";
import { randomToken, sha256Hex } from "./crypto";
import { SESSION_COOKIE, SESSION_DAYS } from "./env";

export type Role = "owner" | "admin" | "user";
export interface SessionUser { id: string; role: Role; name: string }

/** Creates a session row, revokes every other session of the user, sets httpOnly cookie. */
export async function createSession(userId: string, deviceId: string | null, ip: string | null, ua: string | null) {
  const db = supabaseAdmin();
  const token = randomToken(32);
  const tokenHash = await sha256Hex(token);
  await db.from("sessions").update({ revoked_at: new Date().toISOString(), revoke_reason: "new_login" })
    .eq("user_id", userId).is("revoked_at", null);
  const expires = new Date(Date.now() + SESSION_DAYS * 864e5);
  const { error } = await db.from("sessions").insert({
    user_id: userId, device_id: deviceId, token_hash: tokenHash, ip, user_agent: ua, expires_at: expires.toISOString(),
  });
  if (error) throw error;
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", expires,
  });
}

export async function destroyCurrentSession() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) {
    await supabaseAdmin().from("sessions").update({ revoked_at: new Date().toISOString(), revoke_reason: "logout" })
      .eq("token_hash", await sha256Hex(token));
  }
  jar.delete(SESSION_COOKIE);
}

export async function revokeAllSessions(userId: string, reason = "admin_revoke") {
  await supabaseAdmin().from("sessions").update({ revoked_at: new Date().toISOString(), revoke_reason: reason })
    .eq("user_id", userId).is("revoked_at", null);
}

/** The middleware validated the session and injected these headers (client-sent copies are stripped). */
export async function getUser(): Promise<SessionUser | null> {
  const h = await headers();
  const id = h.get("x-user-id");
  if (!id) return null;
  return { id, role: (h.get("x-user-role") as Role) ?? "user", name: decodeURIComponent(h.get("x-user-name") ?? "") };
}

/** Re-validates directly against the DB (no cache). Use in API routes that mutate data. */
export async function getUserStrict(): Promise<SessionUser | null> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const { data } = await supabaseAdmin().rpc("validate_session", { p_token_hash: await sha256Hex(token) });
  const row = Array.isArray(data) ? data[0] : null;
  if (!row) return null;
  return { id: row.user_id, role: row.role, name: row.full_name };
}

export async function requireUser(): Promise<SessionUser> {
  const u = await getUser();
  if (!u) redirect("/login");
  return u;
}
export const isStaff = (r: Role) => r === "owner" || r === "admin";
export async function requireStaff(): Promise<SessionUser> {
  const u = await requireUser();
  if (!isStaff(u.role)) redirect("/");
  return u;
}
