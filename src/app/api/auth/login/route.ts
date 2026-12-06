import { NextResponse } from "next/server";
import { supabaseAdmin, supabaseAnon } from "@/lib/supabase-admin";
import { createSession } from "@/lib/session";
import { clientInfo } from "@/lib/request-info";
import { detectSuspicious, isRateLimited, logAttempt, raiseAlert } from "@/lib/security";

export const runtime = "nodejs";
const fail = (msg: string, status = 400) => NextResponse.json({ error: msg }, { status });

export async function POST(req: Request) {
  const body = await req.json().catch(() => null) as { email?: string; password?: string; fingerprint?: string; deviceLabel?: string } | null;
  const email = body?.email?.trim().toLowerCase() ?? "";
  const password = body?.password ?? "";
  const fingerprint = (body?.fingerprint ?? "").slice(0, 128);
  if (!email || !password || !fingerprint) return fail("يرجى إدخال البريد وكلمة المرور");
  const { ip, ua } = await clientInfo();

  if (await isRateLimited(email, ip)) {
    await logAttempt({ email, ip, fingerprint, ua, success: false, reason: "rate_limited" });
    await raiseAlert(null, "brute_force", { email, ip });
    return fail("محاولات كثيرة. حاول بعد 15 دقيقة", 429);
  }

  const { data: auth, error: authErr } = await supabaseAnon().auth.signInWithPassword({ email, password });
  if (authErr || !auth.user) {
    await logAttempt({ email, ip, fingerprint, ua, success: false, reason: "bad_credentials" });
    return fail("البريد أو كلمة المرور غير صحيحة", 401);
  }
  const userId = auth.user.id;
  const db = supabaseAdmin();
  const { data: profile } = await db.from("profiles").select("id, status, expires_at, max_devices").eq("id", userId).single();
  if (!profile) { await logAttempt({ email, userId, ip, fingerprint, ua, success: false, reason: "no_profile" }); return fail("الحساب غير موجود", 403); }

  if (profile.status === "active" && profile.expires_at && new Date(profile.expires_at) <= new Date()) {
    await db.from("profiles").update({ status: "expired" }).eq("id", userId);
    profile.status = "expired";
  }
  const statusMsg: Record<string, string> = {
    pending: "حسابك بانتظار موافقة الإدارة",
    suspended: "حسابك موقوف. تواصل مع الإدارة",
    expired: "انتهت صلاحية حسابك. تواصل مع الإدارة",
  };
  if (profile.status !== "active") {
    await logAttempt({ email, userId, ip, fingerprint, ua, success: false, reason: `status_${profile.status}` });
    return fail(statusMsg[profile.status] ?? "لا يمكن الدخول", 403);
  }

  // ---- device binding ----
  const { data: existing } = await db.from("devices").select("id").eq("user_id", userId).eq("fingerprint", fingerprint).maybeSingle();
  let deviceId = existing?.id as string | undefined;
  if (deviceId) {
    await db.from("devices").update({ last_seen: new Date().toISOString(), last_ip: ip, user_agent: ua }).eq("id", deviceId);
  } else {
    const { count } = await db.from("devices").select("id", { count: "exact", head: true }).eq("user_id", userId);
    if ((count ?? 0) >= (profile.max_devices ?? 2)) {
      await logAttempt({ email, userId, ip, fingerprint, ua, success: false, reason: "device_limit" });
      await raiseAlert(userId, "device_limit", { ip, ua });
      await detectSuspicious(userId);
      return fail("وصلت للحد الأقصى من الأجهزة المسموح بها. تواصل مع الإدارة لإعادة تعيين الأجهزة", 403);
    }
    const { data: dev, error: devErr } = await db.from("devices")
      .insert({ user_id: userId, fingerprint, label: body?.deviceLabel?.slice(0, 80) ?? null, user_agent: ua, last_ip: ip })
      .select("id").single();
    if (devErr) return fail("وصلت للحد الأقصى من الأجهزة المسموح بها", 403);
    deviceId = dev.id;
  }

  await createSession(userId, deviceId ?? null, ip, ua); // revokes all other sessions
  await db.from("profiles").update({ last_login_at: new Date().toISOString() }).eq("id", userId);
  await logAttempt({ email, userId, ip, fingerprint, ua, success: true });
  await detectSuspicious(userId);
  return NextResponse.json({ ok: true });
}
