import Link from "next/link";
import { requireUser } from "@/lib/session";
import { NAV } from "@/components/nav";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { getPlan, getUserLevels, highestUnlocked, localDate } from "@/lib/learning";

export default async function Home() {
  const user = await requireUser();
  const [plan, levels, { data: stats }] = await Promise.all([
    getPlan(user.id), getUserLevels(user.id),
    supabaseAdmin().from("user_stats").select("points, current_streak, last_active_date").eq("user_id", user.id).maybeSingle(),
  ]);
  const today = localDate(plan.timezone); const yest = localDate(plan.timezone, new Date(Date.now() - 864e5));
  const streak = stats && (stats.last_active_date === today || stats.last_active_date === yest) ? stats.current_streak : 0;
  const level = highestUnlocked(levels);
  return (
    <div className="mx-auto max-w-5xl">
      <h1 className="text-2xl font-bold">أهلاً {user.name} 👋</h1>
      <p className="mt-1 text-slate-500">رحلتك لتعلم الإنجليزية تبدأ من هنا.</p>
      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        <div className="card"><div className="text-sm text-slate-500">الأيام المتتالية</div><div className="mt-2 text-3xl font-bold">🔥 {streak}</div></div>
        <div className="card"><div className="text-sm text-slate-500">النقاط</div><div className="mt-2 text-3xl font-bold">⭐ {stats?.points ?? 0}</div></div>
        <div className="card"><div className="text-sm text-slate-500">المستوى</div><div className="mt-2 text-3xl font-bold">{level ?? "—"}</div></div>
      </div>
      <Link href={level ? "/today" : "/lessons/placement"} className="btn-primary mt-6 w-full py-3 text-base">
        {level ? "📅 ابدأ خطة اليوم" : "🧭 ابدأ باختبار تحديد المستوى"}</Link>
      <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {NAV.slice(1).map((n) => (
          <Link key={n.href} href={n.href} className="card flex flex-col items-center gap-2 py-6 hover:border-brand-500">
            <span className="text-3xl">{n.icon}</span><span className="text-sm font-medium">{n.label}</span>
          </Link>
        ))}
      </div>
    </div>
  );
}
