import "server-only";
import { supabaseAdmin } from "./supabase-admin";

export const WORD_LEVELS = ["A1", "A2", "B1", "B2", "C1"] as const;
export type WordLevel = (typeof WORD_LEVELS)[number];
export const POS_AR: Record<string, string> = {
  noun: "اسم", verb: "فعل", adjective: "صفة", adverb: "ظرف", pronoun: "ضمير", preposition: "حرف جر",
  determiner: "محدِّد", conjunction: "أداة ربط", exclamation: "تعجّب", number: "عدد", "ordinal number": "عدد ترتيبي",
  "modal verb": "فعل مساعد ناقص", "auxiliary verb": "فعل مساعد", "linking verb": "فعل رابط", article: "أداة تعريف/تنكير", particle: "أداة",
};
export const WORD_COLS = "id, word, pos, level, rank, meaning_ar, ipa_uk, ipa_us, audio_uk, audio_us, example_en, example_ar, example_audio";
export interface WordRow {
  id: string; word: string; pos: string | null; level: string; rank: number | null; meaning_ar: string;
  ipa_uk: string | null; ipa_us: string | null; audio_uk: string | null; audio_us: string | null;
  example_en: string | null; example_ar: string | null; example_audio: string | null;
}
export const PAGE_SIZE = 24;

export async function searchWords(o: { level?: string; q?: string; pos?: string; page: number }) {
  let qb = supabaseAdmin().from("words").select(WORD_COLS, { count: "exact" });
  if (o.level && (WORD_LEVELS as readonly string[]).includes(o.level)) qb = qb.eq("level", o.level);
  if (o.pos) qb = qb.eq("pos", o.pos);
  const q = (o.q ?? "").trim().slice(0, 40).replace(/[%_\\,()*]/g, "");
  if (q) qb = /[\u0600-\u06FF]/.test(q) ? qb.ilike("meaning_ar", `%${q}%`) : qb.ilike("word", `${q.toLowerCase()}%`);
  const from = (o.page - 1) * PAGE_SIZE;
  const { data, count } = await qb.order("rank", { ascending: true, nullsFirst: false }).range(from, from + PAGE_SIZE - 1);
  return { words: (data ?? []) as WordRow[], total: count ?? 0 };
}
export async function savedIds(userId: string, ids: string[]) {
  if (!ids.length) return new Set<string>();
  const { data } = await supabaseAdmin().from("user_words").select("word_id").eq("user_id", userId).in("word_id", ids);
  return new Set((data ?? []).map((r) => r.word_id as string));
}
export async function myWordsSummary(userId: string) {
  const db = supabaseAdmin();
  const now = new Date().toISOString();
  const [{ count: total }, { count: due }, { count: learned }] = await Promise.all([
    db.from("user_words").select("word_id", { count: "exact", head: true }).eq("user_id", userId),
    db.from("user_words").select("word_id", { count: "exact", head: true }).eq("user_id", userId).lte("due_at", now),
    db.from("user_words").select("word_id", { count: "exact", head: true }).eq("user_id", userId).gte("interval_days", 21),
  ]);
  return { total: total ?? 0, due: due ?? 0, learned: learned ?? 0 };
}
