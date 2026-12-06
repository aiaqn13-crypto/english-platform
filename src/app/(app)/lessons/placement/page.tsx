import { redirect } from "next/navigation";
import { requireUser } from "@/lib/session";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { getUserLevels } from "@/lib/learning";
import { toPublic } from "@/lib/grading";
import { TestRunner } from "@/components/learn/TestRunner";

export default async function PlacementPage() {
  const user = await requireUser();
  if ((await getUserLevels(user.id)).length) redirect("/lessons");
  const { data } = await supabaseAdmin().from("test_questions").select("id, type, prompt, answer, level, sort_order")
    .eq("kind", "placement").eq("published", true).order("level").order("sort_order").limit(60);
  const questions = (data ?? []).map((q) => toPublic(q));
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <h1 className="text-2xl font-bold">🧭 اختبار تحديد المستوى</h1>
      <p className="text-slate-500">أسئلة قصيرة تتدرج في الصعوبة. أجب بما تعرفه، واضغط «لا أعرف» إن لم تعرف الإجابة — النتيجة تحدد المستوى الذي تبدأ منه.</p>
      <TestRunner kind="placement" questions={questions} />
    </div>
  );
}
