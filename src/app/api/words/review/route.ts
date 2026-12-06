import { getUserStrict } from "@/lib/session";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { bad, ok, unauthorized } from "@/lib/user-guard";
import { sm2, type Grade } from "@/lib/srs";
import { getPlan, recordActivity } from "@/lib/learning";

export const runtime = "nodejs";
// POST { word_id, grade: 0..3 } — grade one card; SM-2 is computed on the server.
export async function POST(req: Request) {
  const user = await getUserStrict();
  if (!user) return unauthorized();
  const b = (await req.json().catch(() => ({}))) as { word_id?: string; grade?: number };
  if (!b.word_id || typeof b.grade !== "number" || ![0, 1, 2, 3].includes(b.grade)) return bad("invalid");
  const db = supabaseAdmin();
  const { data: cur } = await db.from("user_words").select("ease, interval_days, repetitions, lapses, reviews")
    .eq("user_id", user.id).eq("word_id", b.word_id).maybeSingle();
  if (!cur) return bad("not_found", 404);
  const next = sm2(cur, b.grade as Grade);
  const now = new Date().toISOString();
  await db.from("user_words").update({ ...next, last_grade: b.grade, last_reviewed_at: now, reviews: (cur.reviews ?? 0) + 1 })
    .eq("user_id", user.id).eq("word_id", b.word_id);
  await db.from("word_reviews").insert({ user_id: user.id, word_id: b.word_id, grade: b.grade, interval_days: next.interval_days, ease: next.ease });
  // 1 point per card, at most once per word per day (deduped via ref).
  try {
    const plan = await getPlan(user.id);
    await recordActivity(user.id, plan.timezone, { points: 1, reason: "word_review", ref: `${b.word_id}:${now.slice(0, 10)}`, hours: plan.daily_hours });
  } catch { /* points are best-effort */ }
  return ok({ due_at: next.due_at, interval_days: next.interval_days });
}
