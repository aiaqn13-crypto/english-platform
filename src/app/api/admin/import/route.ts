import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { assertStaff } from "@/lib/admin-guard";
import { parseCsv } from "@/lib/csv";
import { randomToken } from "@/lib/crypto";

export const runtime = "nodejs";
export const maxDuration = 60;
/**
 * CSV columns (header row required): email,full_name,password,role,expires_at,phone
 * Only email + full_name are required. Missing password → random one generated and returned.
 */
export async function POST(req: Request) {
  let actor;
  try { actor = await assertStaff(); } catch { return NextResponse.json({ error: "forbidden" }, { status: 403 }); }
  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "لم يتم إرفاق ملف" }, { status: 400 });
  if (file.size > 2_000_000) return NextResponse.json({ error: "الملف كبير جداً (الحد 2MB)" }, { status: 400 });
  const rows = parseCsv(await file.text());
  if (rows.length < 2) return NextResponse.json({ error: "الملف فارغ" }, { status: 400 });
  const header = rows[0].map((h) => h.trim().toLowerCase());
  const idx = (k: string) => header.indexOf(k);
  if (idx("email") < 0 || idx("full_name") < 0) return NextResponse.json({ error: "الأعمدة المطلوبة: email, full_name" }, { status: 400 });
  if (rows.length > 2001) return NextResponse.json({ error: "الحد الأقصى 2000 صف لكل ملف" }, { status: 400 });

  const db = supabaseAdmin();
  const results: { row: number; email: string; ok: boolean; error?: string; password?: string }[] = [];
  const get = (r: string[], k: string) => (idx(k) >= 0 ? (r[idx(k)] ?? "").trim() : "");

  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    const email = get(r, "email").toLowerCase();
    const full_name = get(r, "full_name");
    let role = get(r, "role") || "user";
    if (!["user", "admin", "owner"].includes(role) || (actor.role !== "owner" && role !== "user")) role = "user";
    const exp = get(r, "expires_at");
    const expDate = exp ? new Date(exp) : null;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { results.push({ row: i + 1, email, ok: false, error: "بريد غير صالح" }); continue; }
    if (expDate && isNaN(expDate.getTime())) { results.push({ row: i + 1, email, ok: false, error: "تاريخ غير صالح" }); continue; }
    const given = get(r, "password");
    const password = given.length >= 8 ? given : randomToken(6);
    const { data, error } = await db.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name } });
    if (error || !data.user) { results.push({ row: i + 1, email, ok: false, error: error?.message ?? "خطأ" }); continue; }
    const { error: pErr } = await db.from("profiles").upsert({
      id: data.user.id, email, full_name, role, status: "active", phone: get(r, "phone") || null,
      expires_at: expDate ? expDate.toISOString() : null, approved_by: actor.id, approved_at: new Date().toISOString(),
    });
    results.push({ row: i + 1, email, ok: !pErr, error: pErr?.message, password: given.length >= 8 ? undefined : password });
  }
  return NextResponse.json({ total: results.length, created: results.filter((r) => r.ok).length, results });
}
