import Link from "next/link";
import { notFound } from "next/navigation";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { requireStaff } from "@/lib/session";
import { ConfirmButton } from "@/components/ConfirmButton";
import { deleteUnitAction, saveLessonAction, saveUnitAction } from "../../actions";

const KINDS: Record<string, string> = { grammar: "قواعد", vocab: "مفردات", phonics: "أصوات", reading: "قراءة", listening: "استماع", writing: "كتابة", speaking: "تحدث", test: "اختبار" };
export default async function UnitPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string }> }) {
  await requireStaff();
  const { id } = await params; const { error } = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const db = supabaseAdmin();
  const { data: u } = await db.from("units").select("*, levels(code)").eq("id", id).maybeSingle();
  if (!u) notFound();
  const { data: lessons } = await db.from("lessons").select("id, title_ar, kind, sort_order, est_minutes, published, exercises(count)").eq("unit_id", id).order("sort_order");
  const code = (u.levels as { code: string }).code;
  return (
    <div className="space-y-4">
      <Link href={`/admin/content?level=${code}`} className="text-sm text-brand-600">→ المحتوى · {code}</Link>
      {error && <div className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</div>}
      <form action={saveUnitAction} className="card grid gap-3 md:grid-cols-4">
        <h1 className="text-xl font-bold md:col-span-4">الوحدة: {u.title_ar}</h1>
        <input type="hidden" name="id" value={u.id} />
        <div><label className="label">العنوان بالعربية</label><input name="title_ar" defaultValue={u.title_ar} required className="input" /></div>
        <div><label className="label">العنوان بالإنجليزية</label><input name="title_en" defaultValue={u.title_en ?? ""} className="input" dir="ltr" /></div>
        <div><label className="label">الترتيب</label><input name="sort_order" type="number" defaultValue={u.sort_order} className="input" /></div>
        <label className="flex items-end gap-2 pb-2 text-sm"><input type="checkbox" name="published" defaultChecked={u.published} /> منشورة</label>
        <div className="md:col-span-3"><label className="label">الوصف</label><input name="description_ar" defaultValue={u.description_ar ?? ""} className="input" /></div>
        <div className="flex items-end"><button className="btn-primary w-full">💾 حفظ</button></div>
      </form>
      <div className="card overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead className="bg-slate-100 text-right dark:bg-slate-800"><tr><th className="p-3">الترتيب</th><th className="p-3">الدرس</th><th className="p-3">النوع</th><th className="p-3">التمارين</th><th className="p-3">المدة</th><th className="p-3">الحالة</th></tr></thead>
          <tbody>{(lessons ?? []).map((l) => (
            <tr key={l.id} className="border-t border-slate-100 dark:border-slate-800">
              <td className="p-3">{l.sort_order}</td>
              <td className="p-3"><Link href={`/admin/content/lessons/${l.id}`} className="font-medium text-brand-600 hover:underline">{l.title_ar}</Link></td>
              <td className="p-3">{KINDS[l.kind] ?? l.kind}</td>
              <td className="p-3">{(l.exercises as unknown as { count: number }[])?.[0]?.count ?? 0}</td>
              <td className="p-3">{l.est_minutes} د</td>
              <td className="p-3">{l.published ? "✅ منشور" : "📝 مسودة"}</td>
            </tr>))}
            {!lessons?.length && <tr><td colSpan={6} className="p-6 text-center text-slate-500">لا توجد دروس</td></tr>}
          </tbody>
        </table>
      </div>
      <form action={saveLessonAction} className="card grid gap-3 md:grid-cols-4">
        <h2 className="font-semibold md:col-span-4">➕ درس جديد</h2>
        <input type="hidden" name="unit_id" value={u.id} />
        <div className="md:col-span-2"><label className="label">العنوان بالعربية</label><input name="title_ar" required className="input" /></div>
        <div><label className="label">النوع</label><select name="kind" className="input">{Object.entries(KINDS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
        <div><label className="label">الترتيب</label><input name="sort_order" type="number" defaultValue={(lessons?.length ?? 0) + 1} className="input" /></div>
        <div className="md:col-span-4 flex justify-end"><button className="btn-primary">إضافة ثم تحرير المحتوى</button></div>
      </form>
      <form action={deleteUnitAction} className="text-left">
        <input type="hidden" name="id" value={u.id} />
        <ConfirmButton message="حذف الوحدة وكل دروسها وتمارينها وتقدم الطلاب فيها؟" className="btn-danger">🗑️ حذف الوحدة وكل دروسها</ConfirmButton>
      </form>
    </div>
  );
}
