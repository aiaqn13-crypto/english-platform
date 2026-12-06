import Link from "next/link";
import { requireUser } from "@/lib/session";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { ensureTodayPlan, getPlan, getUserLevels, localDate, PLAN_META } from "@/lib/learning";
import { PlanChecklist } from "@/components/learn/PlanChecklist";

export default async function TodayPage() {
  const user = await requireUser();
  const plan = await getPlan(user.id);
  const [{ items, date }, levels] = await Promise.all([ensureTodayPlan(user.id, plan), getUserLevels(user.id)]);
  const db = supabaseAdmin();
  const [{ data: stats }, { data: goal }] = await Promise.all([
    db.from("user_stats").select("points, current_streak, last_active_date").eq("user_id", user.id).maybeSingle(),
    db.from("daily_goals").select("target_minutes, done_minutes, target_lessons, done_lessons, achieved_at").eq("user_id", user.id).eq("goal_date", date).maybeSingle(),
  ]);
  const yesterday = localDate(plan.timezone, new Date(Date.now() - 864e5));
  const streak = stats && (stats.last_active_date === date || stats.last_active_date === yesterday) ? stats.current_streak : 0;
  const target = goal?.target_minutes ?? plan.daily_hours * 60;
  const doneMin = goal?.done_minutes ?? 0;
  const doneItems = items.filter((i) => i.done_at).length;
  const icons = Object.fromEntries(Object.entries(PLAN_META).map(([k, v]) => [k, v.icon]));

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">📅 خطتي اليوم</h1>
        <Link href="/settings" className="btn-ghost text-sm">⏱️ {plan.daily_hours} {plan.daily_hours === 1 ? "ساعة" : plan.daily_hours === 2 ? "ساعتان" : "ساعات"} يومياً — تغيير</Link>
      </div>
      {!levels.length && (
        <div className="card flex items-center justify-between"><span>ابدأ باختبار تحديد المستوى لتخصيص دروسك.</span><Link href="/lessons/placement" className="btn-primary">ابدأ الاختبار</Link></div>
      )}
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="card"><div className="text-sm text-slate-500">الأيام المتتالية</div><div className="mt-1 text-3xl font-bold">🔥 {streak}</div></div>
        <div className="card"><div className="text-sm text-slate-500">أجزاء الخطة</div><div className="mt-1 text-3xl font-bold">{doneItems} / {items.length}</div></div>
        <div className="card"><div className="text-sm text-slate-500">النقاط</div><div className="mt-1 text-3xl font-bold">⭐ {stats?.points ?? 0}</div></div>
      </div>
      <div className="card">
        <div className="flex justify-between text-sm"><b>🎯 هدف اليوم</b><span>{goal?.achieved_at ? "✅ تحقق!" : `${Math.min(doneMin, target)} / ${target} دقيقة · ${goal?.done_lessons ?? 0} / ${goal?.target_lessons ?? 1} درس`}</span></div>
        <div className="mt-2 h-3 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800"><div className="h-full bg-green-500" style={{ width: `${Math.min(100, (doneMin / target) * 100)}%` }} /></div>
        <p className="mt-2 text-xs text-slate-500">يتحقق الهدف بإكمال وقت الدراسة المحدد ودرس واحد على الأقل (+20 نقطة).</p>
      </div>
      <div className="card"><h2 className="mb-3 font-semibold">أجزاء خطة اليوم</h2><PlanChecklist items={items} icons={icons} /></div>
    </div>
  );
}
