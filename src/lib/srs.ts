/** SM-2 spaced repetition (Anki-style 4 buttons). */
export type Grade = 0 | 1 | 2 | 3;
export interface SrsState { ease: number; interval_days: number; repetitions: number; lapses: number }
export const GRADE_LABELS: Record<Grade, string> = { 0: "مرة أخرى", 1: "صعب", 2: "جيد", 3: "سهل" };

export function sm2(s: SrsState, grade: Grade, now = new Date()): SrsState & { due_at: string } {
  const q = [1, 3, 4, 5][grade];
  let { ease, interval_days, repetitions, lapses } = s;
  ease = Math.min(5, Math.max(1.3, ease + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02))));
  let dueMs: number;
  if (grade === 0) {
    repetitions = 0; lapses += 1; interval_days = 0;
    dueMs = now.getTime() + 10 * 60_000;
  } else {
    repetitions += 1;
    if (repetitions === 1) interval_days = grade === 1 ? 1 : grade === 2 ? 1 : 4;
    else if (repetitions === 2) interval_days = grade === 1 ? 3 : grade === 2 ? 6 : 8;
    else interval_days = Math.round(Math.max(interval_days + 1, interval_days * (grade === 1 ? 1.2 : ease * (grade === 3 ? 1.3 : 1))));
    interval_days = Math.min(interval_days, 365);
    dueMs = now.getTime() + interval_days * 864e5;
  }
  return { ease: Math.round(ease * 100) / 100, interval_days, repetitions, lapses, due_at: new Date(dueMs).toISOString() };
}
export function previewLabel(s: SrsState, g: Grade): string {
  const r = sm2(s, g);
  if (g === 0) return "10 د";
  return r.interval_days === 1 ? "يوم" : r.interval_days < 30 ? `${r.interval_days} يوم` : `${Math.round(r.interval_days / 30)} شهر`;
}
