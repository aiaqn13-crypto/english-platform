import { getUserStrict } from "@/lib/session";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { grade } from "@/lib/grading";
import { getPlan, getUserLevels, levelLessons, nextLevel, recordActivity, unlockLevel } from "@/lib/learning";
import { LEVEL_CODES, type ExResponse, type LevelCode } from "@/lib/exercise-types";
import { bad, ok, unauthorized } from "@/lib/user-guard";

export const runtime = "nodejs";
const PLACEMENT_PASS = 2 / 3; // ratio per level to move on to the next level

// POST { kind: 'placement' | 'level' | 'start_zero', level?, responses: { [questionId]: response } }
export async function POST(req: Request) {
  const user = await getUserStrict();
  if (!user) return unauthorized();
  const b = (await req.json().catch(() => ({}))) as { kind?: string; level?: string; responses?: Record<string, ExResponse> };
  if (JSON.stringify(b).length > 50_000) return bad("too_large");
  const db = supabaseAdmin();
  const plan = await getPlan(user.id);
  const levels = await getUserLevels(user.id);
  const responses = b.responses ?? {};

  if (b.kind === "placement" || b.kind === "start_zero") {
    const { count } = await db.from("test_attempts").select("id", { count: "exact", head: true }).eq("user_id", user.id).eq("kind", "placement");
    if ((count ?? 0) > 0 || levels.length) return bad("already_placed", 409);
    let placed: LevelCode = "A0";
    const perLevel: Record<string, { correct: number; total: number }> = {};
    if (b.kind === "placement") {
      const { data: qs } = await db.from("test_questions").select("id, level, type, answer").eq("kind", "placement").eq("published", true);
      for (const q of qs ?? []) {
        const s = (perLevel[q.level] ??= { correct: 0, total: 0 }); s.total++;
        if (responses[q.id] !== undefined && grade(q.type, q.answer, responses[q.id]).correct) s.correct++;
      }
      for (const lv of LEVEL_CODES) {
        const s = perLevel[lv];
        if (!s || s.total === 0) break; // no questions for this level → stop here
        if (s.correct / s.total >= PLACEMENT_PASS) placed = nextLevel(lv) ?? lv; else break;
      }
    }
    const idx = LEVEL_CODES.indexOf(placed);
    const now = new Date().toISOString();
    await db.from("user_levels").upsert(LEVEL_CODES.slice(0, idx + 1).map((lv, i) => ({
      user_id: user.id, level: lv, source: b.kind === "start_zero" ? "start" : "placement", passed_at: i < idx ? now : null,
    })), { onConflict: "user_id,level" });
    await unlockLevel(user.id, placed, "placement");
    const total = Object.values(perLevel).reduce((a, s) => a + s.total, 0);
    const correct = Object.values(perLevel).reduce((a, s) => a + s.correct, 0);
    const score = total ? Math.round((correct / total) * 100) : 0;
    await db.from("test_attempts").insert({ user_id: user.id, kind: "placement", level: placed, score, passed: true, details: perLevel });
    const r = await recordActivity(user.id, plan.timezone, { points: 10, reason: "placement", ref: "placement", hours: plan.daily_hours });
    return ok({ placed, score, awarded: r.awarded, new_badges: r.new_badges });
  }

  if (b.kind === "level") {
    const level = b.level as LevelCode;
    if (!LEVEL_CODES.includes(level)) return bad("invalid");
    const ul = levels.find((l) => l.level === level);
    if (!ul) return bad("level_locked", 403);
    const ll = await levelLessons(user.id, level);
    if (!ll || ll.completed < ll.total) return bad("lessons_incomplete", 403);
    const [{ data: test }, { data: qs }] = await Promise.all([
      db.from("level_tests").select("pass_score").eq("level", level).eq("published", true).maybeSingle(),
      db.from("test_questions").select("id, type, answer").eq("kind", "level").eq("level", level).eq("published", true),
    ]);
    if (!test || !qs?.length) return bad("no_test", 404);
    const results: Record<string, boolean> = {};
    let correct = 0;
    for (const q of qs) { const c = responses[q.id] !== undefined && grade(q.type, q.answer, responses[q.id]).correct; results[q.id] = c; if (c) correct++; }
    const score = Math.round((correct / qs.length) * 100);
    const passed = score >= test.pass_score;
    await db.from("test_attempts").insert({ user_id: user.id, kind: "level", level, score, passed, details: results });
    let unlocked: LevelCode | null = null; let awarded = 0; let badges: string[] = [];
    if (passed) {
      await db.from("user_levels").update({ passed_at: ul.passed_at ?? new Date().toISOString(), test_score: score }).eq("user_id", user.id).eq("level", level);
      unlocked = nextLevel(level);
      if (unlocked) await unlockLevel(user.id, unlocked, "level_test");
      const r = await recordActivity(user.id, plan.timezone, { points: 50, reason: "level_test", ref: level, hours: plan.daily_hours });
      awarded = r.awarded; badges = r.new_badges;
    }
    return ok({ score, passed, pass: test.pass_score, unlocked, awarded, new_badges: badges, results });
  }
  return bad("invalid");
}
