import "server-only";
import { supabaseAdmin } from "./supabase-admin";
import { LEVEL_CODES, type LevelCode } from "./exercise-types";

export const PLAN_KINDS = ["words", "review", "grammar", "reading", "listening", "writing", "speaking"] as const;
export type PlanKind = (typeof PLAN_KINDS)[number];
export const PLAN_META: Record<PlanKind, { title: string; icon: string; weight: number; href: string }> = {
  words:     { title: "كلمات جديدة",     icon: "🔤", weight: 15, href: "/words" },
  review:    { title: "مراجعة كلماتي",    icon: "🔁", weight: 10, href: "/my-words" },
  grammar:   { title: "درس القواعد",      icon: "📘", weight: 20, href: "/lessons" },
  reading:   { title: "قراءة قصة",        icon: "📖", weight: 15, href: "/stories" },
  listening: { title: "استماع",           icon: "🎧", weight: 15, href: "/listening" },
  writing:   { title: "كتابة",            icon: "✍️", weight: 10, href: "/writing" },
  speaking:  { title: "تحدث ونطق",        icon: "🎤", weight: 15, href: "/speaking" },
};
/** Splits daily hours into section minutes (sums exactly to hours*60). */
export function buildPlan(hours: number): { kind: PlanKind; minutes: number }[] {
  const total = Math.min(3, Math.max(1, Math.round(hours))) * 60;
  const items = PLAN_KINDS.map((k) => ({ kind: k, minutes: Math.round((total * PLAN_META[k].weight) / 100) }));
  const diff = total - items.reduce((a, i) => a + i.minutes, 0);
  items[2].minutes += diff;
  return items;
}

export function isValidTz(tz: string) { try { new Intl.DateTimeFormat("en", { timeZone: tz }); return true; } catch { return false; } }
/** YYYY-MM-DD in the user's timezone. */
export function localDate(tz: string, d = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: isValidTz(tz) ? tz : "UTC", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

export interface StudyPlan { daily_hours: number; timezone: string; reminder_enabled: boolean; reminder_time: string }
export async function getPlan(userId: string): Promise<StudyPlan> {
  const { data } = await supabaseAdmin().from("study_plans").select("daily_hours, timezone, reminder_enabled, reminder_time").eq("user_id", userId).maybeSingle();
  return data ?? { daily_hours: 1, timezone: "Asia/Riyadh", reminder_enabled: false, reminder_time: "19:00" };
}

export async function recordActivity(userId: string, tz: string, o: { points: number; reason: string; ref: string; minutes?: number; lessons?: number; hours?: number }) {
  const { data, error } = await supabaseAdmin().rpc("record_activity", {
    p_user: userId, p_date: localDate(tz), p_points: o.points, p_reason: o.reason, p_ref: o.ref,
    p_minutes: o.minutes ?? 0, p_lessons: o.lessons ?? 0, p_target_minutes: (o.hours ?? 1) * 60,
  });
  if (error) throw error;
  return data as { awarded: number; goal_achieved: boolean; new_badges: string[] };
}

// ---------------- levels & gating ----------------
export async function getUserLevels(userId: string) {
  const { data } = await supabaseAdmin().from("user_levels").select("level, source, passed_at, test_score, unlocked_at").eq("user_id", userId);
  return data ?? [];
}
export function highestUnlocked(levels: { level: string }[]): LevelCode | null {
  let best = -1;
  for (const l of levels) best = Math.max(best, LEVEL_CODES.indexOf(l.level as LevelCode));
  return best >= 0 ? LEVEL_CODES[best] : null;
}
export async function unlockLevel(userId: string, level: LevelCode, source: string) {
  const db = supabaseAdmin();
  await db.from("user_levels").upsert({ user_id: userId, level, source }, { onConflict: "user_id,level", ignoreDuplicates: true });
  const levels = await getUserLevels(userId);
  await db.from("profiles").update({ current_level: highestUnlocked(levels) }).eq("id", userId);
}

/** Ordered published lessons of one level, with completion status for the user. */
export async function levelLessons(userId: string, level: LevelCode) {
  const db = supabaseAdmin();
  const { data: lv } = await db.from("levels").select("id, code, title_ar, description_ar").eq("code", level).single();
  if (!lv) return null;
  const { data: units } = await db.from("units").select("id, title_ar, title_en, description_ar, sort_order, lessons(id, title_ar, title_en, kind, sort_order, est_minutes, published)")
    .eq("level_id", lv.id).eq("published", true).order("sort_order");
  const ordered = (units ?? []).map((u) => ({
    ...u, lessons: ((u.lessons as { id: string; title_ar: string; title_en: string | null; kind: string; sort_order: number; est_minutes: number; published: boolean }[]) ?? [])
      .filter((l) => l.published).sort((a, b) => a.sort_order - b.sort_order),
  }));
  const ids = ordered.flatMap((u) => u.lessons.map((l) => l.id));
  const { data: prog } = ids.length
    ? await db.from("progress").select("lesson_id, status, best_score").eq("user_id", userId).in("lesson_id", ids)
    : { data: [] as { lesson_id: string; status: string; best_score: number | null }[] };
  const pm = new Map((prog ?? []).map((p) => [p.lesson_id, p]));
  let prevDone = true;
  const unitsOut = ordered.map((u) => ({
    ...u, lessons: u.lessons.map((l) => {
      const p = pm.get(l.id); const done = p?.status === "completed";
      const unlocked = prevDone; prevDone = prevDone && done;
      return { ...l, done, unlocked, best: p?.best_score ?? null };
    }),
  }));
  return { level: lv, units: unitsOut, total: ids.length, completed: unitsOut.flatMap((u) => u.lessons).filter((l) => l.done).length };
}

/** Checks a learner may open a lesson: its level is unlocked and all earlier lessons in the level are complete. */
export async function canAccessLesson(userId: string, lessonId: string, staff = false) {
  const db = supabaseAdmin();
  const { data: l } = await db.from("lessons").select("id, published, units!inner(published, levels!inner(code))").eq("id", lessonId).maybeSingle();
  if (!l) return { ok: false as const, reason: "not_found" };
  const unit = l.units as unknown as { published: boolean; levels: { code: LevelCode } };
  if (staff) return { ok: true as const, level: unit.levels.code };
  if (!l.published || !unit.published) return { ok: false as const, reason: "not_found" };
  const levels = await getUserLevels(userId);
  if (!levels.some((x) => x.level === unit.levels.code)) return { ok: false as const, reason: "level_locked" };
  const ll = await levelLessons(userId, unit.levels.code);
  const found = ll?.units.flatMap((u) => u.lessons).find((x) => x.id === lessonId);
  if (!found?.unlocked) return { ok: false as const, reason: "lesson_locked" };
  return { ok: true as const, level: unit.levels.code };
}

export function nextLevel(l: LevelCode): LevelCode | null {
  const i = LEVEL_CODES.indexOf(l); return i >= 0 && i < LEVEL_CODES.length - 1 ? LEVEL_CODES[i + 1] : null;
}

/** Next unfinished lesson in the user's current level (for the daily plan). */
export async function nextLessonHref(userId: string): Promise<{ href: string; title: string } | null> {
  const levels = await getUserLevels(userId);
  const cur = highestUnlocked(levels);
  if (!cur) return null;
  const ll = await levelLessons(userId, cur);
  const l = ll?.units.flatMap((u) => u.lessons).find((x) => x.unlocked && !x.done);
  return l ? { href: `/lessons/${l.id}`, title: l.title_ar } : { href: `/lessons/test/${cur}`, title: `اختبار نهاية ${cur}` };
}

/** New words per day by study time (≈10 words / 15 min of the words section). */
export const NEW_WORDS_PER_DAY: Record<number, number> = { 1: 10, 2: 20, 3: 30 };
async function planRows(userId: string, plan: StudyPlan, date: string) {
  const db = supabaseAdmin();
  const levels = await getUserLevels(userId);
  const cur = highestUnlocked(levels);
  const wordLevel = !cur || cur === "A0" ? "A1" : cur;
  const [next, { count: due }] = await Promise.all([
    nextLessonHref(userId),
    db.from("user_words").select("word_id", { count: "exact", head: true }).eq("user_id", userId).lte("due_at", new Date().toISOString()),
  ]);
  const nWords = NEW_WORDS_PER_DAY[Math.min(3, Math.max(1, Math.round(plan.daily_hours)))] ?? 10;
  return buildPlan(plan.daily_hours).map((it, i) => {
    let title_ar: string = PLAN_META[it.kind].title; let href: string = PLAN_META[it.kind].href;
    if (it.kind === "grammar" && next) { title_ar = `${PLAN_META.grammar.title}: ${next.title}`; href = next.href; }
    if (it.kind === "words") { title_ar = `${PLAN_META.words.title}: ${nWords} كلمات من مستوى ${wordLevel}`; href = `/words?level=${wordLevel}`; }
    if (it.kind === "review") { title_ar = due ? `${PLAN_META.review.title} (${due} مستحقة)` : PLAN_META.review.title; }
    return { user_id: userId, plan_date: date, kind: it.kind, minutes: it.minutes, sort_order: i, title_ar, href };
  });
}

/** Ensures today's plan rows exist (idempotent). */
export async function ensureTodayPlan(userId: string, plan: StudyPlan) {
  const db = supabaseAdmin();
  const date = localDate(plan.timezone);
  const { data: existing } = await db.from("daily_plan_items").select("id, kind, title_ar, minutes, href, sort_order, done_at")
    .eq("user_id", userId).eq("plan_date", date).order("sort_order");
  if (existing && existing.length) return { date, items: existing };
  const rows = await planRows(userId, plan, date);
  await db.from("daily_plan_items").upsert(rows, { onConflict: "user_id,plan_date,kind", ignoreDuplicates: true });
  const { data } = await db.from("daily_plan_items").select("id, kind, title_ar, minutes, href, sort_order, done_at")
    .eq("user_id", userId).eq("plan_date", date).order("sort_order");
  return { date, items: data ?? [] };
}
/** After changing hours: rebuild today's unfinished items, keep finished ones. */
export async function rebuildTodayPlan(userId: string, plan: StudyPlan) {
  const db = supabaseAdmin();
  const date = localDate(plan.timezone);
  await db.from("daily_plan_items").delete().eq("user_id", userId).eq("plan_date", date).is("done_at", null);
  const { data: left } = await db.from("daily_plan_items").select("id").eq("user_id", userId).eq("plan_date", date);
  if (!left?.length) return ensureTodayPlan(userId, plan);
  const rows = await planRows(userId, plan, date);
  await db.from("daily_plan_items").upsert(rows, { onConflict: "user_id,plan_date,kind", ignoreDuplicates: true });
  await db.from("daily_goals").update({ target_minutes: plan.daily_hours * 60 }).eq("user_id", userId).eq("goal_date", date);
}
