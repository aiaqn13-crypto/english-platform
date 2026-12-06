import Link from "next/link";
import { notFound } from "next/navigation";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { requireStaff } from "@/lib/session";
import { examplesText, formValues } from "@/lib/content-form";
import { EX_LABEL } from "@/lib/exercise-types";
import { ConfirmButton } from "@/components/ConfirmButton";
import { ExerciseFields } from "../../ExerciseForm";
import { deleteExerciseAction, deleteLessonAction, saveExerciseAction, saveLessonAction } from "../../actions";

const KINDS: Record<string, string> = { grammar: "قواعد", vocab: "مفردات", phonics: "أصوات", reading: "قراءة", listening: "استماع", writing: "كتابة", speaking: "تحدث", test: "اختبار" };
type Content = { explanation_ar?: string; examples?: { en: string; ar: string }[]; tips_ar?: string };

export default async function LessonEdit({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string; edit?: string }> }) {
  await requireStaff();
  const { id } = await params; const { error, edit } = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const db = supabaseAdmin();
  const { data: l } = await db.from("lessons").select("*, units(id, title_ar)").eq("id", id).maybeSingle();
  if (!l) notFound();
  const { data: exs } = await db.from("exercises").select("id, type, prompt, answer, sort_order, points, explanation_ar").eq("lesson_id", id).order("sort_order");
  const c = (l.content ?? {}) as Content;
  const unit = l.units as { id: string; title_ar: string };
  const editing = exs?.find((e) => e.id === edit);
  const summary = (e: { type: string; prompt: Record<string, unknown>; answer: Record<string, unknown> | null }) =>
    String(e.prompt.question ?? e.prompt.text ?? e.answer?.sentence ?? e.prompt.say ?? e.prompt.instruction ?? "");

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <Link href={`/admin/content/units/${unit.id}`} className="text-sm text-brand-600">→ {unit.title_ar}</Link>
        <Link href={`/lessons/${l.id}`} className="btn-ghost text-sm">👁️ معاينة كطالب</Link>
      </div>
      {error && <div className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</div>}
      <form action={saveLessonAction} className="card grid gap-3 md:grid-cols-4">
        <h1 className="text-xl font-bold md:col-span-4">تحرير الدرس</h1>
        <input type="hidden" name="id" value={l.id} />
        <div className="md:col-span-2"><label className="label">العنوان بالعربية</label><input name="title_ar" defaultValue={l.title_ar} required className="input" /></div>
        <div className="md:col-span-2"><label className="label">العنوان بالإنجليزية</label><input name="title_en" defaultValue={l.title_en ?? ""} className="input" dir="ltr" /></div>
        <div><label className="label">النوع</label><select name="kind" defaultValue={l.kind} className="input">{Object.entries(KINDS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
        <div><label className="label">الترتيب</label><input name="sort_order" type="number" defaultValue={l.sort_order} className="input" /></div>
        <div><label className="label">المدة (دقائق)</label><input name="est_minutes" type="number" min={1} max={240} defaultValue={l.est_minutes} className="input" /></div>
        <label className="flex items-end gap-2 pb-2 text-sm"><input type="checkbox" name="published" defaultChecked={l.published} /> منشور</label>
        <div className="md:col-span-4"><label className="label">ملخص قصير</label><input name="summary_ar" defaultValue={l.summary_ar ?? ""} className="input" /></div>
        <div className="md:col-span-4"><label className="label">شرح القاعدة بالعربية (كل سطر فقرة)</label><textarea name="explanation_ar" rows={8} defaultValue={c.explanation_ar ?? ""} className="input leading-7" /></div>
        <div className="md:col-span-4"><label className="label">الأمثلة — سطر لكل مثال: English sentence | الترجمة</label><textarea name="examples" rows={5} defaultValue={examplesText(c.examples)} className="input" dir="auto" /></div>
        <div className="md:col-span-4"><label className="label">نصيحة (اختياري)</label><input name="tips_ar" defaultValue={c.tips_ar ?? ""} className="input" /></div>
        <div className="md:col-span-4 flex justify-end"><button className="btn-primary">💾 حفظ الدرس</button></div>
      </form>

      <div className="card overflow-x-auto p-0">
        <div className="p-4 font-semibold">التمارين ({exs?.length ?? 0})</div>
        <table className="w-full text-sm">
          <thead className="bg-slate-100 text-right dark:bg-slate-800"><tr><th className="p-3">#</th><th className="p-3">النوع</th><th className="p-3">المحتوى</th><th className="p-3">نقاط</th><th className="p-3">إجراءات</th></tr></thead>
          <tbody>{(exs ?? []).map((e) => (
            <tr key={e.id} className={`border-t border-slate-100 dark:border-slate-800 ${e.id === edit ? "bg-brand-50 dark:bg-brand-700/10" : ""}`}>
              <td className="p-3">{e.sort_order}</td><td className="p-3">{EX_LABEL[e.type] ?? e.type}</td>
              <td className="max-w-md truncate p-3" dir="auto">{summary(e)}</td><td className="p-3">{e.points}</td>
              <td className="p-3"><div className="flex gap-1">
                <Link href={`?edit=${e.id}#exform`} className="btn-ghost px-2 py-1 text-xs">تعديل</Link>
                <form action={deleteExerciseAction}><input type="hidden" name="id" value={e.id} /><input type="hidden" name="lesson_id" value={l.id} />
                  <ConfirmButton message="حذف هذا التمرين؟" className="btn-ghost px-2 py-1 text-xs text-red-600">حذف</ConfirmButton></form>
              </div></td>
            </tr>))}
            {!exs?.length && <tr><td colSpan={5} className="p-6 text-center text-slate-500">لا توجد تمارين</td></tr>}
          </tbody>
        </table>
      </div>

      <form id="exform" key={editing?.id ?? "new"} action={saveExerciseAction} className="card space-y-3">
        <h2 className="font-semibold">{editing ? "✏️ تعديل التمرين" : "➕ تمرين جديد"}</h2>
        <input type="hidden" name="lesson_id" value={l.id} />
        {editing && <input type="hidden" name="id" value={editing.id} />}
        <ExerciseFields v={editing ? formValues(editing.type, editing.prompt, editing.answer) : undefined} />
        <div className="grid gap-3 md:grid-cols-3">
          <div><label className="label">الترتيب</label><input name="sort_order" type="number" defaultValue={editing?.sort_order ?? (exs?.length ?? 0) + 1} className="input" /></div>
          <div><label className="label">النقاط</label><input name="points" type="number" min={0} max={20} defaultValue={editing?.points ?? 1} className="input" /></div>
          <div><label className="label">شرح بعد الإجابة (اختياري)</label><input name="explanation_ar" defaultValue={editing?.explanation_ar ?? ""} className="input" /></div>
        </div>
        <div className="flex justify-end gap-2">
          {editing && <Link href={`/admin/content/lessons/${l.id}`} className="btn-ghost">إلغاء</Link>}
          <button className="btn-primary">💾 حفظ التمرين</button>
        </div>
      </form>

      <form action={deleteLessonAction} className="text-left">
        <input type="hidden" name="id" value={l.id} /><input type="hidden" name="unit_id" value={unit.id} />
        <ConfirmButton message="حذف الدرس وكل تمارينه؟" className="btn-danger">🗑️ حذف الدرس</ConfirmButton>
      </form>
    </div>
  );
}
