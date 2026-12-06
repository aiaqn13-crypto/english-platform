import "server-only";
import type { ExResponse, ExType, PublicExercise } from "./exercise-types";

type Json = Record<string, unknown>;
export const norm = (s: unknown) =>
  String(s ?? "").toLowerCase().replace(/[’‘`]/g, "'").replace(/[.,!?;:"]+/g, " ").replace(/\s+/g, " ").trim();

/** Deterministic shuffle (stable between renders, differs per exercise). */
function shuffle<T>(arr: T[], seed: string): T[] {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) { h = Math.imul(h ^ (h >>> 13), 1274126177); const j = Math.abs(h) % (i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  if (a.length > 1 && a.every((v, i) => v === arr[i])) a.push(a.shift()!);
  return a;
}

export function toPublic(row: { id: string; type: string; prompt: Json; answer: Json | null; points?: number | null }): PublicExercise {
  const p = row.prompt ?? {}; const a = (row.answer ?? {}) as Json;
  const base: PublicExercise = { id: row.id, type: row.type as ExType, points: row.points ?? 1 };
  switch (row.type) {
    case "mcq": return { ...base, question: String(p.question ?? ""), options: (p.options as string[]) ?? [] };
    case "gap": return { ...base, text: String(p.text ?? ""), hint: p.hint ? String(p.hint) : undefined };
    case "order": return { ...base, instruction: String(p.instruction ?? ""), translation_ar: p.translation_ar ? String(p.translation_ar) : undefined,
      tokens: shuffle(String(a.sentence ?? "").split(/\s+/).filter(Boolean), row.id) };
    case "match": {
      const pairs = ((a.pairs as [string, string][]) ?? []);
      return { ...base, instruction: String(p.instruction ?? ""), left: pairs.map((x) => x[0]), right: shuffle(pairs.map((x) => x[1]), row.id) };
    }
    case "dictation": return { ...base, hint: p.hint ? String(p.hint) : undefined, audio: p.audio ? String(p.audio) : undefined,
      say: p.audio ? undefined : String(p.say ?? "") };
    default: return base;
  }
}

/** Returns correctness + a human-readable correct answer. */
export function grade(type: string, answer: Json | null, response: ExResponse): { correct: boolean; solution: string } {
  const a = (answer ?? {}) as Json;
  switch (type) {
    case "mcq": return { correct: Number(response) === Number(a.index), solution: String(a.index_text ?? "") };
    case "gap":
    case "dictation": {
      const accept = ((a.accept as string[]) ?? []).map(norm);
      return { correct: accept.includes(norm(response)), solution: String((a.accept as string[])?.[0] ?? "") };
    }
    case "order": {
      const r = Array.isArray(response) ? (response as string[]).join(" ") : String(response);
      return { correct: norm(r) === norm(a.sentence), solution: String(a.sentence ?? "") };
    }
    case "match": {
      const pairs = (a.pairs as [string, string][]) ?? [];
      const r = Array.isArray(response) ? (response as [string, string][]) : [];
      const map = new Map(r.filter(Array.isArray).map((x) => [String(x[0]), String(x[1])]));
      return { correct: pairs.length > 0 && pairs.every(([l, rt]) => map.get(l) === rt), solution: pairs.map((x) => `${x[0]} = ${x[1]}`).join("، ") };
    }
    default: return { correct: false, solution: "" };
  }
}
/** mcq solution text needs the options. */
export function solutionText(type: string, prompt: Json, answer: Json | null, s: string) {
  if (type === "mcq") return String(((prompt.options as string[]) ?? [])[Number((answer as Json)?.index)] ?? "");
  return s;
}
