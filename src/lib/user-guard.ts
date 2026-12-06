import "server-only";
import { NextResponse } from "next/server";
import { getUserStrict, type SessionUser } from "./session";

/** Strict (uncached) check for every learner mutation (routes / server actions). */
export async function assertUser(): Promise<SessionUser> {
  const u = await getUserStrict();
  if (!u) throw new Error("unauthorized");
  return u;
}
export const unauthorized = () => NextResponse.json({ error: "unauthorized" }, { status: 401 });
export const bad = (error: string, status = 400) => NextResponse.json({ error }, { status, headers: { "Cache-Control": "private, no-store" } });
export const ok = (body: unknown) => NextResponse.json(body, { headers: { "Cache-Control": "private, no-store" } });
