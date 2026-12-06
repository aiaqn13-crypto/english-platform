import { notFound } from "next/navigation";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { requireStaff } from "@/lib/session";
import { ALERT_LABEL, fmt, ROLE_LABEL, STATUS_LABEL } from "@/lib/labels";
import { setUserLevelAction } from "../../content/actions";
import { deleteUserAction, resetDevicesAction, revokeSessionsAction, updateUserAction } from "../../actions";

const toLocalInput = (d?: string | null) => (d ? new Date(d).toISOString().slice(0, 16) : "");

export default async function UserDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const me = await requireStaff();
  const db = supabaseAdmin();
  const { data: u } = await db.from("profiles").select("*").eq("id", id).maybeSingle();
  if (!u) notFound();
  const [devices, sessions, attempts, alerts, progress, study] = await Promise.all([
    db.from("devices").select("*").eq("user_id", id).order("last_seen", { ascending: false }),
    db.from("sessions").select("id, ip, user_agent, created_at, last_seen, revoked_at, revoke_reason").eq("user_id", id).order("created_at", { ascending: false }).limit(10),
    db.from("login_attempts").select("ip, success, reason, created_at").eq("user_id", id).order("created_at", { ascending: false }).limit(15),
    db.from("security_alerts").select("id, kind, created_at, resolved").eq("user_id", id).order("created_at", { ascending: false }).limit(10),
    db.from("progress").select("status", { count: "exact" }).eq("user_id", id).eq("status", "completed"),
    db.from("study_sessions").select("minutes").eq("user_id", id).limit(10000),
  ]);
  const minutes = (study.data ?? []).reduce((a, r) => a + (r.minutes ?? 0), 0);
  const canEditRole = me.role === "owner" && me.id !== id;
  const editable = me.role === "owner" || u.role === "user";

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">{u.full_name} <span className="text-base font-normal text-slate-500" dir="ltr">{u.email}</span></h1>
      {u.request_note && <div className="card text-sm"><b>ملاحظة الطلب:</b> {u.request_note}</div>}
      <div className="grid gap-3 md:grid-cols-4">
        <div className="card"><div className="text-xs text-slate-500">ساعات الدراسة</div><div className="text-2xl font-bold">{(minutes / 60).toFixed(1)}</div></div>
        <div className="card"><div className="text-xs text-slate-500">دروس مكتملة</div><div className="text-2xl font-bold">{progress.count ?? 0}</div></div>
        <div className="card"><div className="text-xs text-slate-500">المستوى</div><div className="text-2xl font-bold">{u.current_level ?? "—"}</div></div>
        <div className="card"><div className="text-xs text-slate-500">آخر دخول</div><div className="text-sm font-bold">{fmt(u.last_login_at)}</div></div>
      </div>

      {editable ? (
        <form action={updateUserAction} className="card grid gap-3 md:grid-cols-3">
          <input type="hidden" name="id" value={u.id} />
          <div><label className="label">الاسم</label><input name="full_name" defaultValue={u.full_name} className="input" /></div>
          <div><label className="label">الجوال</label><input name="phone" defaultValue={u.phone ?? ""} className="input" dir="ltr" /></div>
          <div><label className="label">الحالة</label><select name="status" defaultValue={u.status} className="input">
            {Object.entries(STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
          <div><label className="label">الصلاحية</label><select name="role" defaultValue={u.role} className="input" disabled={!canEditRole}>
            {Object.entries(ROLE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
          <div><label className="label">تاريخ الانتهاء (اختياري)</label><input type="datetime-local" name="expires_at" defaultValue={toLocalInput(u.expires_at)} className="input" /></div>
          <div><label className="label">الحد الأقصى للأجهزة</label><input type="number" min={1} max={5} name="max_devices" defaultValue={u.max_devices} className="input" /></div>
          <div><label className="label">كلمة مرور جديدة (اتركها فارغة)</label><input type="password" name="new_password" minLength={8} className="input" dir="ltr" /></div>
          <div className="flex items-end md:col-span-2"><button className="btn-primary">💾 حفظ التغييرات</button></div>
        </form>
      ) : <div className="card text-sm text-slate-500">لا تملك صلاحية تعديل هذا الحساب.</div>}

      {editable && (
        <div className="card flex flex-wrap gap-2">
          <form action={revokeSessionsAction}><input type="hidden" name="id" value={u.id} /><button className="btn-danger">⛔ سحب الوصول (إنهاء كل الجلسات)</button></form>
          <form action={resetDevicesAction}><input type="hidden" name="id" value={u.id} /><button className="btn-ghost">📱 إعادة تعيين الأجهزة</button></form>
          {me.id !== u.id && <form action={deleteUserAction}><input type="hidden" name="id" value={u.id} /><button className="btn-ghost text-red-600">🗑️ حذف المستخدم</button></form>}
        </div>
      )}

      {editable && (
        <form action={setUserLevelAction} className="card flex flex-wrap items-end gap-2">
          <input type="hidden" name="user_id" value={u.id} />
          <div><label className="label">تعيين مستوى الطالب يدوياً (يفتح المستويات السابقة له)</label>
            <select name="level" defaultValue={u.current_level ?? "A0"} className="input">{["A0", "A1", "A2", "B1", "B2", "C1"].map((l) => <option key={l}>{l}</option>)}</select></div>
          <button className="btn-ghost">🎚️ تعيين المستوى</button>
        </form>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <div className="card"><h2 className="mb-2 font-semibold">الأجهزة ({devices.data?.length ?? 0} / {u.max_devices})</h2>
          <ul className="space-y-1 text-sm">{(devices.data ?? []).map((d) => <li key={d.id} className="rounded bg-slate-100 p-2 dark:bg-slate-800"><div dir="ltr" className="truncate">{d.label || d.user_agent}</div><div className="text-xs text-slate-500">IP: {d.last_ip ?? "—"} · {fmt(d.last_seen)}</div></li>)}</ul></div>
        <div className="card"><h2 className="mb-2 font-semibold">الجلسات</h2>
          <ul className="space-y-1 text-sm">{(sessions.data ?? []).map((s) => <li key={s.id} className="flex justify-between rounded bg-slate-100 p-2 dark:bg-slate-800"><span>{fmt(s.created_at)} · {s.ip ?? "—"}</span><span className={s.revoked_at ? "text-slate-500" : "text-green-600"}>{s.revoked_at ? `منتهية (${s.revoke_reason ?? ""})` : "نشطة"}</span></li>)}</ul></div>
        <div className="card"><h2 className="mb-2 font-semibold">محاولات الدخول</h2>
          <ul className="space-y-1 text-sm">{(attempts.data ?? []).map((a, i) => <li key={i} className="flex justify-between"><span>{fmt(a.created_at)} · {a.ip ?? "—"}</span><span className={a.success ? "text-green-600" : "text-red-600"}>{a.success ? "ناجحة" : a.reason}</span></li>)}</ul></div>
        <div className="card"><h2 className="mb-2 font-semibold">التنبيهات</h2>
          <ul className="space-y-1 text-sm">{(alerts.data ?? []).map((a) => <li key={a.id} className="flex justify-between"><span>{ALERT_LABEL[a.kind] ?? a.kind}</span><span>{fmt(a.created_at)} {a.resolved ? "✓" : "⚠️"}</span></li>)}</ul></div>
      </div>
    </div>
  );
}
