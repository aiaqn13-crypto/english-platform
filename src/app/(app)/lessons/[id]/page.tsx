import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { isStaff, requireUser } from "@/lib/session";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { canAccessLesson, levelLessons } from "@/lib/learning";
import { toPublic } from "@/lib/grading";
import { LessonPlayer } from "@/components/learn/LessonPlayer";

type Content = { explanation_ar?: string; examples?: { en: string; ar: string }[]; tips_ar?: string };

export default async function LessonPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const access = await canAccessLesson(user.id, id, isStaff(user.role));
  if (!access.ok) {
    if (access.reason === "not_found") notFound();
    redirect(access.reason === "level_locked" ? "/lessons" : "/lessons?locked=1");
  }
  const db = supabaseAdmin();
  const [{ data: lesson }, { data: exs }, ll] = await Promise.all([
    db.from("lessons").select("id, title_ar, title_en, summary_ar, content, est_minutes, units(title_ar)").eq("id", id).single(),
    db.from("exercises").select("id, type, prompt, answer, points, sort_order").eq("lesson_id", id).order("sort_order"),
    levelLessons(user.id, access.level),
  ]);
  if (!lesson) notFound();
  const flat = ll?.units.flatMap((u) => u.lessons) ?? [];
  const idx = flat.findIndex((l) => l.id === id);
  const nextHref = idx >= 0 && flat[idx + 1] ? `/lessons/${flat[idx + 1].id}` : `/lessons?level=${access.level}`;
  const c = (lesson.content ?? {}) as Content;
  const unit = lesson.units as unknown as { title_ar: string } | null;

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <Link href={`/lessons?level=${access.level}`} className="text-sm text-brand-600">→ {access.level} · {unit?.title_ar}</Link>
      <h1 className="text-2xl font-bold">{lesson.title_ar} {lesson.title_en && <span className="text-base font-normal text-slate-500" dir="ltr">{lesson.title_en}</span>}</h1>
      {c.explanation_ar && (
        <div className="card no-select">
          <h2 className="mb-2 font-semibold">📖 الشرح</h2>
          <div className="space-y-2 leading-8">{c.explanation_ar.split("\n").map((p, i) => <p key={i} dir="auto">{p}</p>)}</div>
        </div>
      )}
      {!!c.examples?.length && (
        <div className="card no-select">
          <h2 className="mb-2 font-semibold">💬 أمثلة</h2>
          <ul className="space-y-2">{c.examples.map((e, i) => (
            <li key={i} className="rounded-xl bg-slate-100 p-3 dark:bg-slate-800"><div dir="ltr" className="text-left font-medium">{e.en}</div><div className="text-sm text-slate-500">{e.ar}</div></li>
          ))}</ul>
        </div>
      )}
      {c.tips_ar && <div className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-900/30 dark:text-amber-200">💡 {c.tips_ar}</div>}
      <h2 className="pt-2 font-semibold">✏️ التمارين</h2>
      <LessonPlayer lessonId={lesson.id} exercises={(exs ?? []).map((e) => toPublic(e))} nextHref={nextHref} />
    </div>
  );
}
