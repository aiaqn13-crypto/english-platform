import Link from "next/link";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { ALERT_LABEL, fmt } from "@/lib/labels";
import { resolveAlertAction } from "../actions";

export default async function AlertsPage({ searchParams }: { searchParams: Promise<{ all?: string }> }) {
  const { all } = await searchParams;
  let q = supabaseAdmin().from("security_alerts").select("id, user_id, kind, details, resolved, created_at, profiles!security_alerts_user_id_fkey(full_name, email)")
    .order("created_at", { ascending: false }).limit(200);
  if (!all) q = q.eq("resolved", false);
  const { data, error } = await q;
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between"><h1 className="text-2xl font-bold">التنبيهات الأمنية</h1>
        <Link href={all ? "/admin/alerts" : "/admin/alerts?all=1"} className="btn-ghost">{all ? "المفتوحة فقط" : "عرض الكل"}</Link></div>
      {error && <div className="card text-red-600">{error.message}</div>}
      <div className="card overflow-x-auto p-0"><table className="w-full text-sm">
        <thead className="bg-slate-100 text-right dark:bg-slate-800"><tr><th className="p-3">النوع</th><th className="p-3">المستخدم</th><th className="p-3">التفاصيل</th><th className="p-3">الوقت</th><th className="p-3"></th></tr></thead>
        <tbody>{(data ?? []).map((a) => {
          const p = (Array.isArray(a.profiles) ? a.profiles[0] : a.profiles) as { full_name: string; email: string } | null;
          return (
            <tr key={a.id} className="border-t border-slate-100 dark:border-slate-800">
              <td className="p-3">⚠️ {ALERT_LABEL[a.kind] ?? a.kind}</td>
              <td className="p-3">{a.user_id ? <Link className="text-brand-600 hover:underline" href={`/admin/users/${a.user_id}`}>{p?.full_name || p?.email}</Link> : "—"}</td>
              <td className="max-w-md p-3"><code dir="ltr" className="block truncate text-xs">{JSON.stringify(a.details)}</code></td>
              <td className="p-3">{fmt(a.created_at)}</td>
              <td className="p-3">{!a.resolved ? <form action={resolveAlertAction}><input type="hidden" name="id" value={a.id} /><button className="btn-ghost px-2 py-1 text-xs">تمت المعالجة</button></form> : "✓"}</td>
            </tr>);
        })}
        {(data ?? []).length === 0 && <tr><td colSpan={5} className="p-6 text-center text-slate-500">لا توجد تنبيهات</td></tr>}</tbody>
      </table></div>
    </div>
  );
}
