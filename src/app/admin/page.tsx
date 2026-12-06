import Link from "next/link";
import { supabaseAdmin } from "@/lib/supabase-admin";

type Stats = {
  total_users: number; active_users: number; pending_users: number; suspended_users: number;
  dau: number; dau_logins: number; mau: number; study_hours_30d: number; study_hours_total: number;
  levels: Record<string, number>; completions: number; started: number;
  top_lessons: { id: string; title_ar: string; users: number }[]; open_alerts: number;
};

export default async function AdminDashboard() {
  const { data, error } = await supabaseAdmin().rpc("admin_stats");
  const s = (data ?? {}) as Partial<Stats>;
  const rate = s.started ? Math.round(((s.completions ?? 0) / s.started) * 100) : 0;
  const cards = [
    ["إجمالي المستخدمين", s.total_users], ["النشطون", s.active_users], ["بانتظار الموافقة", s.pending_users], ["الموقوفون", s.suspended_users],
    ["النشطون اليوم (دراسة)", s.dau], ["دخول آخر 24 ساعة", s.dau_logins], ["النشطون شهرياً", s.mau], ["التنبيهات المفتوحة", s.open_alerts],
    ["ساعات الدراسة (30 يوم)", s.study_hours_30d], ["إجمالي ساعات الدراسة", s.study_hours_total], ["الدروس المكتملة", s.completions], ["نسبة الإكمال", `${rate}%`],
  ] as const;
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">الإحصائيات</h1>
      {error && <div className="card text-red-600">تعذر تحميل الإحصائيات: {error.message}</div>}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {cards.map(([k, v]) => <div key={k} className="card"><div className="text-xs text-slate-500">{k}</div><div className="mt-1 text-2xl font-bold">{v ?? 0}</div></div>)}
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <div className="card">
          <h2 className="mb-3 font-semibold">توزيع المستويات</h2>
          {Object.entries(s.levels ?? {}).length === 0 ? <p className="text-sm text-slate-500">لا توجد بيانات بعد</p> :
            <ul className="space-y-2">{Object.entries(s.levels ?? {}).map(([lvl, c]) => {
              const max = Math.max(...Object.values(s.levels ?? { x: 1 }));
              return <li key={lvl} className="text-sm"><div className="flex justify-between"><span>{lvl === "unset" ? "لم يُحدد" : lvl}</span><span>{c}</span></div>
                <div className="mt-1 h-2 rounded bg-slate-100 dark:bg-slate-800"><div className="h-2 rounded bg-brand-500" style={{ width: `${(c / max) * 100}%` }} /></div></li>;
            })}</ul>}
        </div>
        <div className="card">
          <h2 className="mb-3 font-semibold">أكثر الدروس استخداماً</h2>
          {(s.top_lessons ?? []).length === 0 ? <p className="text-sm text-slate-500">لا توجد بيانات بعد</p> :
            <ol className="list-decimal space-y-1 pr-5 text-sm">{s.top_lessons!.map((l) => <li key={l.id}>{l.title_ar} — {l.users} طالب</li>)}</ol>}
        </div>
      </div>
      {(s.pending_users ?? 0) > 0 && <Link href="/admin/users?status=pending" className="btn-primary">مراجعة الطلبات المعلقة ({s.pending_users})</Link>}
    </div>
  );
}
