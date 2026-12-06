import Link from "next/link";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { requireStaff } from "@/lib/session";
import { formValues } from "@/lib/content-form";
import { EX_LABEL, LEVEL_CODES, type LevelCode } from "@/lib/exercise-types";
import { ConfirmButton } from "@/components/ConfirmButton";
import { ExerciseFields } from "../ExerciseForm";
import { deleteQuestionAction, saveLevelTestAction, saveQuestionAction } from "../actions";

export default async function TestsAdmin({ searchParams }: { searchParams: Promise<{ kind?: string; level?: string; edit?: string; error?: string }> }) {
  await requireStaff();
  const sp = await searchParams;
  const kind = sp.kind === "level" ? "level" : "placement";
  const level: LevelCode = LEVEL_CODES.includes(sp.level as LevelCode) ? (sp.level as LevelCode) : "A0";
  const db = supabaseAdmin();
  let q = db.from("test_questions").select("id, level, type, prompt, answer, sort_order, published").eq("kind", kind).order("level").order("sort_order");
  if (kind === "level") q = q.eq("level", level);
  const [{ data: qs }, { data: test }] = await Promise.all([q, db.from("level_tests").select("*").eq("level", level).maybeSingle()]);
  const editing = qs?.find((x) => x.id === sp.edit);
  const qsOf = (o: Record<string, string>) => new URLSearchParams({ kind, level, ...o }).toString();
  return (
    <div className="space-y-4">
      <Link href="/admin/content" className="text-sm text-brand-600">→ إدارة المحتوى</Link>
      <h1 className="text-2xl font-bold">📝 الاختبارات</h1>
      {sp.error && <div className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{sp.error}</div>}
      <div className="flex flex-wrap gap-2">
        <Link href="?kind=placement" className={`rounded-xl border px-3 py-1.5 text-sm ${kind === "placement" ? "border-brand-500 bg-brand-50 font-bold dark:bg-brand-700/20" : "border-slate-300 dark:border-slate-700"}`}>🧭 تحديد المستوى</Link>
        {LEVEL_CODES.map((l) => <Link key={l} href={`?kind=level&level=${l}`} className={`rounded-xl border px-3 py-1.5 text-sm ${kind === "level" && l === level ? "border-brand-500 bg-brand-50 font-bold dark:bg-brand-700/20" : "border-slate-300 dark:border-slate-700"}`}>نهاية {l}</Link>)}
      </div>
      {kind === "placement" ? (
        <p className="text-sm text-slate-500">كل سؤال يُنسب لمستوى. يتقدم الطالب مستوى كلما أجاب على ثلثي أسئلة المستوى على الأقل بشكل صحيح، ويتوقف عند أول مستوى يقل فيه عن ذلك.</p>
      ) : (
        <form action={saveLevelTestAction} className="card grid gap-3 md:grid-cols-4">
          <input type="hidden" name="level" value={level} />
          <div className="md:col-span-2"><label className="label">عنوان الاختبار</label><input name="title_ar" defaultValue={test?.title_ar ?? `اختبار نهاية ${level}`} className="input" /></div>
          <div><label className="label">درجة النجاح %</label><input name="pass_score" type="number" min={1} max={100} defaultValue={test?.pass_score ?? 70} className="input" /></div>
          <label className="flex items-end gap-2 pb-2 text-sm"><input type="checkbox" name="published" defaultChecked={test?.published ?? true} /> مفعّل
            <button className="btn-primary mr-auto">💾 حفظ</button></label>
          {!test && <p className="text-xs text-amber-600 md:col-span-4">لم يُنشأ الاختبار بعد — بدون اختبار مفعّل لا يمكن للطالب الانتقال من هذا المستوى.</p>}
        </form>
      )}
      <div className="card overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead className="bg-slate-100 text-right dark:bg-slate-800"><tr><th className="p-3">#</th><th className="p-3">المستوى</th><th className="p-3">النوع</th><th className="p-3">السؤال</th><th className="p-3">الحالة</th><th className="p-3">إجراءات</th></tr></thead>
          <tbody>{(qs ?? []).map((x) => (
            <tr key={x.id} className="border-t border-slate-100 dark:border-slate-800">
              <td className="p-3">{x.sort_order}</td><td className="p-3">{x.level}</td><td className="p-3">{EX_LABEL[x.type]}</td>
              <td className="max-w-md truncate p-3" dir="auto">{String(x.prompt.question ?? x.prompt.text ?? x.answer?.sentence ?? x.prompt.say ?? x.prompt.instruction ?? "")}</td>
              <td className="p-3">{x.published ? "✅" : "📝"}</td>
              <td className="p-3"><div className="flex gap-1">
                <Link href={`?${qsOf({ edit: x.id })}#qform`} className="btn-ghost px-2 py-1 text-xs">تعديل</Link>
                <form action={deleteQuestionAction}><input type="hidden" name="id" value={x.id} />
                  <ConfirmButton message="حذف السؤال؟" className="btn-ghost px-2 py-1 text-xs text-red-600">حذف</ConfirmButton></form></div></td>
            </tr>))}
            {!qs?.length && <tr><td colSpan={6} className="p-6 text-center text-slate-500">لا توجد أسئلة</td></tr>}
          </tbody>
        </table>
      </div>
      <form id="qform" key={editing?.id ?? "new"} action={saveQuestionAction} className="card space-y-3">
        <h2 className="font-semibold">{editing ? "✏️ تعديل السؤال" : "➕ سؤال جديد"}</h2>
        <input type="hidden" name="kind" value={kind} />
        {editing && <input type="hidden" name="id" value={editing.id} />}
        <ExerciseFields v={editing ? formValues(editing.type, editing.prompt, editing.answer) : undefined} />
        <div className="grid gap-3 md:grid-cols-3">
          {kind === "placement"
            ? <div><label className="label">مستوى صعوبة السؤال</label><select name="level" defaultValue={editing?.level ?? "A0"} className="input">{LEVEL_CODES.map((l) => <option key={l}>{l}</option>)}</select></div>
            : <input type="hidden" name="level" value={level} />}
          <div><label className="label">الترتيب</label><input name="sort_order" type="number" defaultValue={editing?.sort_order ?? (qs?.length ?? 0) + 1} className="input" /></div>
          <label className="flex items-end gap-2 pb-2 text-sm"><input type="checkbox" name="published" defaultChecked={editing?.published ?? true} /> منشور</label>
        </div>
        <div className="flex justify-end gap-2">
          {editing && <Link href={`?${qsOf({})}`} className="btn-ghost">إلغاء</Link>}
          <button className="btn-primary">💾 حفظ السؤال</button></div>
      </form>
    </div>
  );
}
