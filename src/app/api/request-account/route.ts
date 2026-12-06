import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { clientInfo } from "@/lib/request-info";

export const runtime = "nodejs";
export async function POST(req: Request) {
  const b = await req.json().catch(() => null) as { email?: string; password?: string; fullName?: string; phone?: string; note?: string } | null;
  const email = b?.email?.trim().toLowerCase() ?? "";
  const fullName = b?.fullName?.trim().slice(0, 120) ?? "";
  const password = b?.password ?? "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !fullName || password.length < 8)
    return NextResponse.json({ error: "تحقق من البيانات (كلمة المرور 8 أحرف على الأقل)" }, { status: 400 });

  const db = supabaseAdmin();
  const { ip } = await clientInfo();
  // basic abuse guard: max 5 requests per IP per hour
  if (ip) {
    const since = new Date(Date.now() - 3600e3).toISOString();
    const { count } = await db.from("login_attempts").select("id", { count: "exact", head: true }).eq("ip", ip).eq("reason", "account_request").gte("created_at", since);
    if ((count ?? 0) >= 5) return NextResponse.json({ error: "طلبات كثيرة، حاول لاحقاً" }, { status: 429 });
  }
  const { data, error } = await db.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: fullName } });
  await db.from("login_attempts").insert({ email, ip, success: false, reason: "account_request" });
  if (error || !data.user) {
    // do not reveal whether the email exists
    return NextResponse.json({ ok: true });
  }
  await db.from("profiles").upsert({
    id: data.user.id, email, full_name: fullName, phone: b?.phone?.slice(0, 30) ?? null,
    request_note: b?.note?.slice(0, 500) ?? null, role: "user", status: "pending",
  });
  return NextResponse.json({ ok: true });
}
