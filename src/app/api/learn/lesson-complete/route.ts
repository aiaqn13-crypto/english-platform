import { getUserStrict, isStaff } from "@/lib/session";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { canAccessLesson, getPlan, recordActivity } from "@/lib/learning";
import { bad, ok, unauthorized } from "@/lib/user-guard";

export const runtime = "nodejs";
const PASS = 60; // % of exercises correct (latest attempt) to complete a lesson
// POST { lessonId, minutes } — score is computed on the server from stored attempts.
export async function POST(req: Request) {
  const user = await getUserStrict();
  if (!user) return unauthorized();
  const b = (await req.json().catch(() => ({}))) as { lessonId?: string; minutes?: number };
  if (!b.lessonId) return bad("invalid");
  const access = await canAccessLesson(user.id, b.lessonId, isStaff(user.role));
  if (!access.ok) return bad(access.reason, 403);
  const db = supabaseAdmin();
  const [{ data: lesson }, { data: exs }, { data: atts }, { data: prev }] = await Promise.all([
    db.from("lessons").select("id, est_minutes").eq("id", b.lessonId).single(),
    db.from("exercises").select("id").eq("lesson_id", b.lessonId),
    db.from("exercise_attempts").select("exercise_id, correct, created_at").eq("user_id", user.id).eq("lesson_id", b.lessonId)
      .order("created_at", { ascending: false }).limit(1000),
    db.from("progress").select("status, best_score, attempts, minutes").eq("user_id", user.id).eq("lesson_id", b.lessonId).maybeSingle(),
  ]);
  const ids = new Set((exs ?? []).map((e) => e.id));
  const latest = new Map<string, boolean>();
  for (const a of atts ?? []) if (ids.has(a.exercise_id) && !latest.has(a.exercise_id)) latest.set(a.exercise_id, a.correct);
  const correct = [...latest.values()].filter(Boolean).length;
  const score = ids.size ? Math.round((correct / ids.size) * 100) : 100;
  const passed = score >= PASS;
  const minutes = Math.max(0, Math.min(Math.round(Number(b.minutes) || 0), (lesson?.est_minutes ?? 15) * 3, 240));
  const wasDone = prev?.status === "completed";
  await db.from("progress").upsert({
    user_id: user.id, lesson_id: b.lessonId,
    status: wasDone || passed ? "completed" : "started",
    score, best_score: Math.max(score, prev?.best_score ?? 0), attempts: (prev?.attempts ?? 0) + 1,
    minutes: (prev?.minutes ?? 0) + minutes,
    completed_at: wasDone ? undefined : passed ? new Date().toISOString() : null,
    updated_at: new Date().toISOString(),
  }, { onConflict: "user_id,lesson_id" });
  const plan = await getPlan(user.id);
  const r = await recordActivity(user.id, plan.timezone, {
    points: passed ? 10 : 0, reason: "lesson:grammar", ref: b.lessonId, minutes,
    lessons: passed && !wasDone ? 1 : 0, hours: plan.daily_hours,
  });
  return ok({ score, passed, pass: PASS, awarded: r.awarded, goal_achieved: r.goal_achieved, new_badges: r.new_badges });
}
