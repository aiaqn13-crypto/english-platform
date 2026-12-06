import { NextRequest, NextResponse } from "next/server";
import { sha256Hex } from "@/lib/crypto";
import { SESSION_COOKIE, SESSION_CACHE_MS } from "@/lib/env";

const PUBLIC_PATHS = ["/login", "/request-account", "/api/auth/login", "/api/request-account"];
type Cached = { at: number; user: { user_id: string; role: string; full_name: string } | null };
// Per-instance short cache. Revocation propagates within SESSION_CACHE_MS at most.
const cache = new Map<string, Cached>();

async function validate(tokenHash: string) {
  const hit = cache.get(tokenHash);
  if (hit && Date.now() - hit.at < SESSION_CACHE_MS) return hit.user;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  try {
    const r = await fetch(`${url}/rest/v1/rpc/validate_session`, {
      method: "POST",
      headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ p_token_hash: tokenHash }),
      cache: "no-store",
    });
    const rows = r.ok ? await r.json() : [];
    const user = Array.isArray(rows) && rows[0] ? rows[0] : null;
    if (cache.size > 5000) cache.clear();
    cache.set(tokenHash, { at: Date.now(), user });
    return user;
  } catch {
    return null;
  }
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const headers = new Headers(req.headers);
  headers.delete("x-user-id"); headers.delete("x-user-role"); headers.delete("x-user-name");

  const isPublic = PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(p + "/"));
  const token = req.cookies.get(SESSION_COOKIE)?.value;
  const user = token ? await validate(await sha256Hex(token)) : null;

  if (!user) {
    if (isPublic) return NextResponse.next({ request: { headers } });
    if (pathname.startsWith("/api/")) {
      const res = NextResponse.json({ error: "unauthorized" }, { status: 401 });
      if (token) res.cookies.delete(SESSION_COOKIE);
      return res;
    }
    const url = req.nextUrl.clone(); url.pathname = "/login"; url.search = token ? "?reason=expired" : "";
    const res = NextResponse.redirect(url);
    if (token) res.cookies.delete(SESSION_COOKIE);
    return res;
  }

  if ((pathname.startsWith("/admin") || pathname.startsWith("/api/admin")) && user.role !== "owner" && user.role !== "admin") {
    if (pathname.startsWith("/api/")) return NextResponse.json({ error: "forbidden" }, { status: 403 });
    return NextResponse.redirect(new URL("/", req.url));
  }
  if (pathname === "/login" || pathname === "/request-account") return NextResponse.redirect(new URL("/", req.url));

  headers.set("x-user-id", user.user_id);
  headers.set("x-user-role", user.role);
  headers.set("x-user-name", encodeURIComponent(user.full_name ?? ""));
  const res = NextResponse.next({ request: { headers } });
  res.headers.set("Cache-Control", "private, no-store");
  return res;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icons/|manifest.webmanifest|sw.js|offline.html).*)"],
};
