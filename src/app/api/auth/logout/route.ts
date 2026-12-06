import { NextResponse } from "next/server";
import { destroyCurrentSession } from "@/lib/session";
export async function POST(req: Request) {
  await destroyCurrentSession();
  return NextResponse.redirect(new URL("/login", req.url), 303);
}
