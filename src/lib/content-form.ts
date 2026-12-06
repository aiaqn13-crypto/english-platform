import "server-only";
import { EX_TYPES, type ExType } from "./exercise-types";

type Json = Record<string, unknown>;
const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const lines = (s: string) => s.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

/** Converts the no-code admin form into {type, prompt, answer}. Throws a readable Arabic error. */
export function exerciseFromForm(fd: FormData): { type: ExType; prompt: Json; answer: Json } {
  const type = str(fd, "type") as ExType;
  if (!EX_TYPES.includes(type)) throw new Error("نوع التمرين غير صالح");
  const accept = lines(str(fd, "accept"));
  switch (type) {
    case "mcq": {
      const options = lines(str(fd, "options"));
      const idx = Number(str(fd, "correct")) - 1;
      if (!str(fd, "question") || options.length < 2) throw new Error("أدخل السؤال وخيارين على الأقل");
      if (!(idx >= 0 && idx < options.length)) throw new Error("رقم الإجابة الصحيحة غير صالح");
      return { type, prompt: { question: str(fd, "question"), options }, answer: { index: idx } };
    }
    case "gap": {
      const text = str(fd, "text");
      if (!text.includes("___")) throw new Error("ضع ___ (ثلاث شرطات سفلية) مكان الفراغ");
      if (!accept.length) throw new Error("أدخل إجابة مقبولة واحدة على الأقل");
      return { type, prompt: { text, hint: str(fd, "hint") || undefined }, answer: { accept } };
    }
    case "order": {
      const sentence = str(fd, "sentence");
      if (sentence.split(/\s+/).length < 2) throw new Error("الجملة يجب أن تحتوي كلمتين على الأقل");
      return { type, prompt: { instruction: str(fd, "instruction") || "رتّب الكلمات", translation_ar: str(fd, "translation_ar") || undefined }, answer: { sentence } };
    }
    case "match": {
      const pairs = lines(str(fd, "pairs")).map((l) => l.split("=").map((x) => x.trim())).filter((p) => p.length === 2 && p[0] && p[1]);
      if (pairs.length < 2) throw new Error("أدخل زوجين على الأقل بصيغة: يسار = يمين");
      return { type, prompt: { instruction: str(fd, "instruction") || "صِل" }, answer: { pairs } };
    }
    case "dictation": {
      const say = str(fd, "say"); const audio = str(fd, "audio").replace(/^\/+/, "");
      if (!say && !audio) throw new Error("أدخل النص المنطوق أو مسار ملف الصوت");
      if (audio.includes("..")) throw new Error("مسار الصوت غير صالح");
      return { type, prompt: { say: say || undefined, audio: audio || undefined, hint: str(fd, "hint") || undefined }, answer: { accept: accept.length ? accept : [say] } };
    }
  }
}

/** Inverse: values to prefill the form. */
export function formValues(type: string, prompt: Json, answer: Json | null) {
  const a = (answer ?? {}) as Json;
  return {
    type,
    question: String(prompt.question ?? ""),
    options: ((prompt.options as string[]) ?? []).join("\n"),
    correct: a.index != null ? String(Number(a.index) + 1) : "",
    text: String(prompt.text ?? ""), hint: String(prompt.hint ?? ""),
    accept: ((a.accept as string[]) ?? []).join("\n"),
    sentence: String(a.sentence ?? ""), instruction: String(prompt.instruction ?? ""), translation_ar: String(prompt.translation_ar ?? ""),
    pairs: ((a.pairs as string[][]) ?? []).map((p) => `${p[0]} = ${p[1]}`).join("\n"),
    say: String(prompt.say ?? ""), audio: String(prompt.audio ?? ""),
  };
}
export type FormValues = ReturnType<typeof formValues>;

/** Examples textarea: one per line "English | العربية". */
export const parseExamples = (s: string) => lines(s).map((l) => { const [en, ...ar] = l.split("|"); return { en: en.trim(), ar: ar.join("|").trim() }; }).filter((e) => e.en);
export const examplesText = (ex?: { en: string; ar: string }[]) => (ex ?? []).map((e) => `${e.en} | ${e.ar}`).join("\n");
