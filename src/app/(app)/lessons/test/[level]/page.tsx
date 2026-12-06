import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/lib/session";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { getUserLevels, levelLessons } from "@/lib/learning";
import { toPublic } from "@/lib/grading";
import { LEVEL_CODES, type LevelCode } from "@/lib/exercise-types";
import { TestRunner } from "@/components/learn/TestRunner";

export default async function LevelTestPage({ params }: { params: Promise<{ level: string }> }) {
  const user = await requireUser();
  const { level } = await params;
  if (!LEVEL_CODES.includes(level as LevelCode)) notFound();
  const levels = await getUserLevels(user.id);
  if (!levels.some((l) => l.level === level)) redirect("/lessons");
  const ll = await levelLessons(user.id, level as LevelCode);
  if (!ll || ll.completed < ll.total) redirect(`/lessons?level=${level}`);
  const db = supabaseAdmin();
  const [{ data: test }, { data: qs }] = await Promise.all([
    db.from("level_tests").select("title_ar, pass_score").eq("level", level).eq("published", true).maybeSingle(),
    db.from("test_questions").select("id, type, prompt, answer, sort_order").eq("kind", "level").eq("level", level).eq("published", true).order("sort_order"),
  ]);
  if (!test) notFound();
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <h1 className="text-2xl font-bold">📝 {test.title_ar}</h1>
      <p className="text-slate-500">درجة النجاح {test.pass_score}%. النجاح يفتح المستوى التالي.</p>
      <TestRunner kind="level" level={level} questions={(qs ?? []).map((q) => toPublic(q))} />
    </div>
  );
}
