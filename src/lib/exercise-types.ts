// Shared (client-safe) exercise types. Answers are NEVER sent to the browser.
export type ExType = "mcq" | "order" | "match" | "gap" | "dictation";
export const EX_TYPES: ExType[] = ["mcq", "order", "match", "gap", "dictation"];
export const EX_LABEL: Record<string, string> = {
  mcq: "اختيار من متعدد", order: "ترتيب جملة", match: "توصيل", gap: "املأ الفراغ", dictation: "استمع واكتب",
};
export interface PublicExercise {
  id: string;
  type: ExType;
  points: number;
  question?: string;       // mcq
  options?: string[];      // mcq
  text?: string;           // gap (contains ___)
  hint?: string;
  instruction?: string;
  translation_ar?: string; // order
  tokens?: string[];       // order (shuffled)
  left?: string[];         // match
  right?: string[];        // match (shuffled)
  audio?: string;          // dictation storage path (signed on demand)
  say?: string;            // dictation fallback text for device speech when no audio file exists
}
export type ExResponse = number | string | string[] | [string, string][];
export const LEVEL_CODES = ["A0", "A1", "A2", "B1", "B2", "C1"] as const;
export type LevelCode = (typeof LEVEL_CODES)[number];
