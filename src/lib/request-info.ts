import "server-only";
import { headers } from "next/headers";
export async function clientInfo() {
  const h = await headers();
  const fwd = h.get("x-forwarded-for")?.split(",")[0]?.trim();
  const ip = fwd || h.get("x-real-ip") || null;
  return { ip: ip && /^[0-9a-fA-F:.]+$/.test(ip) ? ip : null, ua: h.get("user-agent")?.slice(0, 400) ?? null };
}
