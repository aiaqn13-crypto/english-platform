import { requireUser } from "@/lib/session";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { getPlan, getUserLevels, localDate } from "@/lib/learning";
import { LEVEL_CODES } from "@/lib/exercise-types";

export default async function ProgressPage() {
  const user = await requireUser();
  const db = supabaseAdmin();
  const plan = await getPlan(user.id);
  const since = localDate(plan.timezone, new Date(Date.now() - 27 * 864e5));
  const [{ data: stats }, { data: badges }, { data: mine }, levels, { data: study }, { data: lessons }, { data: done }, { data: events }] = await Promise.all([
    db.from("user_stats").select("points, current_streak, longest_streak, last_active_date").eq("user_id", user.id).maybeSingle(),
    db.from("badges").select("code, title_ar, description_ar, icon").order("sort_order"),
    db.from("user_badges").select("badge_code, earned_at").eq("user_id", user.id),
    getUserLevels(user.id),
    db.from("study_sessions").select("study_date, minutes").eq("user_id", user.id).gte("study_date", since).limit(5000),
    db.from("lessons").select("id, units!inner(published, levels!inner(code))").eq("published", true).eq("units.published", true),
    db.from("progress").select("lesson_id").eq("user_id", user.id).eq("status", "completed"),
    db.from("point_events").select("points, reason, created_at").eq("user_id", user.id).order("created_at", { ascending: false }).limit(10),
  ]);
  const earned = new Map((mine ?? []).map((b) => [b.badge_code, b.earned_at]));
  const doneSet = new Set((done ?? []).map((d) => d.lesson_id));
  const perLevel: Record<string, { total: number; done: number }> = {};
  for (const l of lessons ?? []) {
    const code = (l.units as unknown as { levels: { code: string } }).levels.code;
    const s = (perLevel[code] ??= { total: 0, done: 0 }); s.total++; if (doneSet.has(l.id)) s.done++;
  }
  const byDay = new Map<string, number>();
  for (const s of study ?? []) byDay.set(s.study_date, (byDay.get(s.study_date) ?? 0) + s.minutes);
  const days = Array.from({ length: 28 }, (_, i) => localDate(plan.timezone, new Date(Date.now() - (27 - i) * 864e5)));
  const maxMin = Math.max(plan.daily_hours * 60, ...days.map((d) => byDay.get(d) ?? 0));
  const totalMin = [...byDay.values()].reduce((a, b) => a + b, 0);
  const lvMap = new Map(levels.map((l) => [l.level, l]));
  const REASON: Record<string, string> = { exercise: "تمرين", goal: "هدف يومي", level_test: "اختبار مستوى", placement: "تحديد المستوى" };

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <h1 className="text-2xl font-bold">📈 تقدمي</h1>
      <div className="grid gap-3 sm:grid-cols-4">
        <div className="card"><div className="text-sm text-slate-500">النقاط</div><div className="mt-1 text-3xl font-bold">⭐ {stats?.points ?? 0}</div></div>
        <div className="card"><div className="text-sm text-slate-500">الأيام المتتالية</div><div className="mt-1 text-3xl font-bold">🔥 {stats?.current_streak ?? 0}</div><div className="text-xs text-slate-500">الأطول: {stats?.longest_streak ?? 0}</div></div>
        <div className="card"><div className="text-sm text-slate-500">دروس مكتملة</div><div className="mt-1 text-3xl font-bold">📘 {doneSet.size}</div></div>
        <div className="card"><div className="text-sm text-slate-500">دراسة آخر 28 يوماً</div><div className="mt-1 text-3xl font-bold">{(totalMin / 60).toFixed(1)} س</div></div>
      </div>

      <div className="card">
        <h2 className="mb-3 font-semibold">المستويات</h2>
        <div className="space-y-3">
          {LEVEL_CODES.map((code) => {
            const s = perLevel[code] ?? { total: 0, done: 0 }; const ul = lvMap.get(code);
            const pct = s.total ? Math.round((s.done / s.total) * 100) : 0;
            return (
              <div key={code} className={ul ? "" : "opacity-50"}>
                <div className="flex justify-between text-sm"><span>{ul?.passed_at ? "✅" : ul ? "📖" : "🔒"} {code}</span>
                  <span>{s.done}/{s.total} درس{ul?.test_score != null ? ` · الاختبار ${Math.round(ul.test_score)}%` : ""}</span></div>
                <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800"><div className="h-full bg-brand-600" style={{ width: `${ul?.passed_at ? 100 : pct}%` }} /></div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="card">
        <h2 className="mb-3 font-semibold">دقائق الدراسة (آخر 4 أسابيع)</h2>
        <div className="flex h-32 items-end gap-1" dir="ltr">
          {days.map((d) => { const m = byDay.get(d) ?? 0; return (
            <div key={d} className="flex-1" title={`${d}: ${m} د`}>
              <div className={`w-full rounded-t ${m >= plan.daily_hours * 60 ? "bg-green-500" : "bg-brand-500"}`} style={{ height: `${Math.max(m ? 4 : 1, (m / maxMin) * 120)}px` }} />
            </div>); })}
        </div>
        <p className="mt-2 text-xs text-slate-500">الأخضر = يوم حققت فيه وقت الدراسة كاملاً.</p>
      </div>

      <div className="card">
        <h2 className="mb-3 font-semibold">🏅 الشارات ({earned.size} / {badges?.length ?? 0})</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {(badges ?? []).map((b) => { const at = earned.get(b.code); return (
            <div key={b.code} className={`rounded-xl border p-3 text-center ${at ? "border-amber-300 bg-amber-50 dark:border-amber-700 dark:bg-amber-900/20" : "border-slate-200 opacity-40 grayscale dark:border-slate-800"}`}>
              <div className="text-3xl">{b.icon}</div><div className="mt-1 text-sm font-semibold">{b.title_ar}</div>
              <div className="text-xs text-slate-500">{b.description_ar}</div>
              {at && <div className="mt-1 text-[10px] text-slate-400">{new Date(at).toLocaleDateString("ar")}</div>}
            </div>); })}
        </div>
      </div>

      <div className="card">
        <h2 className="mb-2 font-semibold">آخر النقاط</h2>
        <ul className="divide-y divide-slate-100 text-sm dark:divide-slate-800">
          {(events ?? []).map((e, i) => (
            <li key={i} className="flex justify-between py-2"><span>{REASON[e.reason] ?? (e.reason.startsWith("lesson") ? "إكمال درس" : e.reason.startsWith("plan") ? "جزء من الخطة" : e.reason)}</span>
              <span className="text-amber-600">+{e.points} · {new Date(e.created_at).toLocaleDateString("ar")}</span></li>
          ))}
          {!events?.length && <li className="py-2 text-slate-500">لا توجد نقاط بعد — ابدأ أول درس!</li>}
        </ul>
      </div>
    </div>
  );
}
