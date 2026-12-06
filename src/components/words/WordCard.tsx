import { PlayButton } from "./PlayButton";
import { SaveButton } from "./SaveButton";

export interface WordCardData {
  id: string; word: string; pos: string | null; posAr: string; level: string; meaning_ar: string;
  ipa_uk: string | null; ipa_us: string | null; audio_uk: string | null; audio_us: string | null;
  example_en: string | null; example_ar: string | null; example_audio: string | null; saved: boolean;
}
const LEVEL_COLORS: Record<string, string> = {
  A1: "bg-green-100 text-green-800 dark:bg-green-500/15 dark:text-green-300", A2: "bg-teal-100 text-teal-800 dark:bg-teal-500/15 dark:text-teal-300",
  B1: "bg-sky-100 text-sky-800 dark:bg-sky-500/15 dark:text-sky-300", B2: "bg-indigo-100 text-indigo-800 dark:bg-indigo-500/15 dark:text-indigo-300",
  C1: "bg-purple-100 text-purple-800 dark:bg-purple-500/15 dark:text-purple-300",
};
export const levelClass = (l: string) => LEVEL_COLORS[l] ?? "bg-slate-100 text-slate-700";

export function WordCard({ w }: { w: WordCardData }) {
  return (
    <article className="card card-hover flex flex-col gap-3 !cursor-default">
      <div className="flex items-start justify-between gap-2">
        <div dir="ltr" className="text-left">
          <h3 className="text-xl font-bold">{w.word}</h3>
          <div className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-slate-500" dir="ltr">
            {w.ipa_uk && <span title="UK">🇬🇧 {w.ipa_uk}</span>}
            {w.ipa_us && w.ipa_us !== w.ipa_uk && <span title="US">🇺🇸 {w.ipa_us}</span>}
          </div>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          <span className={`badge ${levelClass(w.level)}`}>{w.level}</span>
          <span className="text-xs text-slate-500">{w.posAr}</span>
        </div>
      </div>
      <p className="text-lg font-semibold text-brand-700 dark:text-brand-100">{w.meaning_ar}</p>
      {w.example_en && (
        <div className="rounded-xl bg-slate-50 p-3 text-sm dark:bg-slate-800/60">
          <div className="flex items-start gap-2" dir="ltr">
            <p className="flex-1 text-left">{w.example_en}</p>
            <PlayButton text={w.example_en} accent="uk" path={w.example_audio} label="" small />
          </div>
          {w.example_ar && <p className="mt-1 text-slate-500">{w.example_ar}</p>}
        </div>
      )}
      <div className="mt-auto flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-1.5"><PlayButton text={w.word} accent="uk" path={w.audio_uk} /><PlayButton text={w.word} accent="us" path={w.audio_us} /></div>
        <SaveButton wordId={w.id} initial={w.saved} />
      </div>
    </article>
  );
}
