import Link from "next/link";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { requireStaff } from "@/lib/session";
import { saveUnitAction } from "./actions";

export default async function ContentPage({ searchParams }: { searchParams: Promise<{ level?: string; error?: string }> }) {
  await requireStaff();
  const sp = await searchParams;
  const db = supabaseAdmin();
  const { data: levels } = await db.from("levels").select("id, code, title_ar").order("sort_order");
  const sel = levels?.find((l) => l.code === sp.level) ?? levels?.[0];
  const { data: units } = sel ? await db.from("units").select("id, title_ar, title_en, sort_order, published, lessons(count)").eq("level_id", sel.id).order("sort_order") : { data: [] };
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2"><h1 className="text-2xl font-bold">📚 إدارة المحتوى</h1>
        <Link href="/admin/content/tests" className="btn-ghost">📝 اختبار تحديد المستوى واختبارات المستويات</Link></div>
      {sp.error && <div className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{sp.error}</div>}
      <div className="flex flex-wrap gap-2">{(levels ?? []).map((l) => (
        <Link key={l.code} href={`?level=${l.code}`} className={`rounded-xl border px-3 py-1.5 text-sm ${l.code === sel?.code ? "border-brand-500 bg-brand-50 font-bold dark:bg-brand-700/20" : "border-slate-300 dark:border-slate-700"}`}>{l.code} · {l.title_ar}</Link>))}</div>
      <div className="card overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead className="bg-slate-100 text-right dark:bg-slate-800"><tr><th className="p-3">الترتيب</th><th className="p-3">الوحدة</th><th className="p-3">الدروس</th><th className="p-3">الحالة</th></tr></thead>
          <tbody>{(units ?? []).map((u) => (
            <tr key={u.id} className="border-t border-slate-100 dark:border-slate-800">
              <td className="p-3">{u.sort_order}</td>
              <td className="p-3"><Link href={`/admin/content/units/${u.id}`} className="font-medium text-brand-600 hover:underline">{u.title_ar}</Link> <span className="text-slate-500" dir="ltr">{u.title_en}</span></td>
              <td className="p-3">{(u.lessons as unknown as { count: number }[])?.[0]?.count ?? 0}</td>
              <td className="p-3">{u.published ? "✅ منشورة" : "📝 مسودة"}</td>
            </tr>))}
            {!units?.length && <tr><td colSpan={4} className="p-6 text-center text-slate-500">لا توجد وحدات</td></tr>}
          </tbody>
        </table>
      </div>
      {sel && (
        <form action={saveUnitAction} className="card grid gap-3 md:grid-cols-4">
          <h2 className="font-semibold md:col-span-4">➕ وحدة جديدة في {sel.code}</h2>
          <input type="hidden" name="level" value={sel.code} />
          <div><label className="label">العنوان بالعربية</label><input name="title_ar" required className="input" /></div>
          <div><label className="label">العنوان بالإنجليزية</label><input name="title_en" className="input" dir="ltr" /></div>
          <div><label className="label">الترتيب</label><input name="sort_order" type="number" defaultValue={(units?.length ?? 0) + 1} className="input" /></div>
          <label className="flex items-end gap-2 pb-2 text-sm"><input type="checkbox" name="published" /> منشورة</label>
          <div className="md:col-span-3"><label className="label">الوصف</label><input name="description_ar" className="input" /></div>
          <div className="flex items-end"><button className="btn-primary w-full">إضافة</button></div>
        </form>
      )}
    </div>
  );
}
