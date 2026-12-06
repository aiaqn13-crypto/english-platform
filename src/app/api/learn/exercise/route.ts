import { getUserStrict, isStaff } from "@/lib/session";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { grade, solutionText } from "@/lib/grading";
import { canAccessLesson, getPlan, recordActivity } from "@/lib/learning";
import { bad, ok, unauthorized } from "@/lib/user-guard";
import type { ExResponse } from "@/lib/exercise-types";

export const runtime = "nodejs";
// POST { exerciseId, response } → { correct, solution, explanation, awarded }
export async function POST(req: Request) {
  const user = await getUserStrict();
  if (!user) return unauthorized();
  const b = (await req.json().catch(() => ({}))) as { exerciseId?: string; response?: ExResponse };
  if (!b.exerciseId || b.response === undefined || JSON.stringify(b.response).length > 4000) return bad("invalid");
  const db = supabaseAdmin();
  const { data: ex } = await db.from("exercises").select("id, lesson_id, type, prompt, answer, points, explanation_ar").eq("id", b.exerciseId).maybeSingle();
  if (!ex) return bad("not_found", 404);
  const access = await canAccessLesson(user.id, ex.lesson_id, isStaff(user.role));
  if (!access.ok) return bad(access.reason, 403);
  const g = grade(ex.type, ex.answer, b.response);
  await db.from("exercise_attempts").insert({ user_id: user.id, exercise_id: ex.id, lesson_id: ex.lesson_id, correct: g.correct, response: b.response });
  let awarded = 0;
  if (g.correct) {
    const plan = await getPlan(user.id);
    // points only once per exercise (first correct answer)
    awarded = (await recordActivity(user.id, plan.timezone, { points: ex.points ?? 1, reason: "exercise", ref: ex.id, hours: plan.daily_hours })).awarded;
  }
  return ok({ correct: g.correct, solution: solutionText(ex.type, ex.prompt, ex.answer, g.solution), explanation: ex.explanation_ar, awarded });
}
