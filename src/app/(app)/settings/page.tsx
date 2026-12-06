import { ThemeToggle } from "@/components/ThemeToggle";
import { requireUser } from "@/lib/session";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { getPlan } from "@/lib/learning";
import { saveStudyPlanAction } from "./actions";
import { NotifyPermission, TzField } from "@/components/learn/ReminderClient";

export default async function SettingsPage() {
  const user = await requireUser();
  const db = supabaseAdmin();
  const [{ data: p }, { data: devices }, plan] = await Promise.all([
    db.from("profiles").select("email, full_name, expires_at, max_devices").eq("id", user.id).single(),
    db.from("devices").select("id, label, user_agent, last_seen").eq("user_id", user.id).order("last_seen", { ascending: false }),
    getPlan(user.id),
  ]);
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <h1 className="text-2xl font-bold">⚙️ الإعدادات</h1>
      <div className="card space-y-2">
        <h2 className="font-semibold">الحساب</h2>
        <div className="text-sm">الاسم: {p?.full_name}</div>
        <div className="text-sm">البريد: <span dir="ltr">{p?.email}</span></div>
        {p?.expires_at && <div className="text-sm">صالح حتى: {new Date(p.expires_at).toLocaleDateString("ar")}</div>}
      </div>
      <form action={saveStudyPlanAction} className="card space-y-3">
        <h2 className="font-semibold">📅 خطة الدراسة والتذكير</h2>
        <div>
          <label className="label">وقت الدراسة اليومي</label>
          <div className="grid grid-cols-3 gap-2">
            {[1, 2, 3].map((h) => (
              <label key={h} className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-300 p-3 has-[:checked]:border-brand-500 has-[:checked]:bg-brand-50 dark:border-slate-700 dark:has-[:checked]:bg-brand-700/20">
                <input type="radio" name="daily_hours" value={h} defaultChecked={plan.daily_hours === h} /> {h === 1 ? "ساعة" : h === 2 ? "ساعتان" : "3 ساعات"}
              </label>
            ))}
          </div>
          <p className="mt-1 text-xs text-slate-500">تغيير الوقت يعيد توزيع خطة اليوم (الأجزاء المكتملة تبقى كما هي).</p>
        </div>
        <TzField defaultValue={plan.timezone} />
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="reminder_enabled" defaultChecked={plan.reminder_enabled} /> تفعيل التذكير اليومي</label>
          <div><label className="label">وقت التذكير</label><input type="time" name="reminder_time" defaultValue={plan.reminder_time.slice(0, 5)} className="input" dir="ltr" /></div>
        </div>
        <NotifyPermission />
        <button className="btn-primary">💾 حفظ</button>
      </form>
      <div className="card flex items-center justify-between"><h2 className="font-semibold">المظهر</h2><ThemeToggle /></div>
      <div className="card">
        <h2 className="mb-2 font-semibold">أجهزتي ({devices?.length ?? 0} / {p?.max_devices ?? 2})</h2>
        <ul className="space-y-2 text-sm">
          {(devices ?? []).map((d) => (
            <li key={d.id} className="rounded-xl bg-slate-100 p-2 dark:bg-slate-800">
              <div className="truncate" dir="ltr">{d.label || d.user_agent}</div>
              <div className="text-xs text-slate-500">آخر استخدام: {new Date(d.last_seen).toLocaleString("ar")}</div>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-slate-500">لتغيير الأجهزة المسجلة تواصل مع الإدارة.</p>
      </div>
    </div>
  );
}
