import { NextResponse } from "next/server";
import { getUserStrict } from "@/lib/session";
import { signAudio, signAudioMany } from "@/lib/audio";

export const runtime = "nodejs";
// GET /api/audio/sign?path=words/uk/hello.mp3   |  POST { paths: [...] }
export async function GET(req: Request) {
  const user = await getUserStrict();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const path = new URL(req.url).searchParams.get("path") ?? "";
  const url = await signAudio(path);
  if (!url) return NextResponse.json({ error: "not_found" }, { status: 404 });
  return NextResponse.json({ url, expiresIn: 120 }, { headers: { "Cache-Control": "private, no-store" } });
}
export async function POST(req: Request) {
  const user = await getUserStrict();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const b = await req.json().catch(() => ({})) as { paths?: string[] };
  const urls = await signAudioMany((b.paths ?? []).slice(0, 100));
  return NextResponse.json({ urls, expiresIn: 120 }, { headers: { "Cache-Control": "private, no-store" } });
}
