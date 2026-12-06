"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { GRADE_LABELS, previewLabel, type Grade, type SrsState } from "@/lib/srs";
import { PlayButton } from "./PlayButton";
import { playPronunciation } from "./speak";

export interface ReviewCard {
  id: string; word: string; posAr: string; level: string; meaning_ar: string; ipa_uk: string | null; ipa_us: string | null;
  audio_uk: string | null; audio_us: string | null; example_en: string | null; example_ar: string | null; srs: SrsState;
}
const GRADE_STYLE: Record<Grade, string> = {
  0: "bg-red-600 hover:bg-red-700", 1: "bg-amber-500 hover:bg-amber-600", 2: "bg-green-600 hover:bg-green-700", 3: "bg-brand-600 hover:bg-brand-700",
};

export function ReviewSession({ cards: initial }: { cards: ReviewCard[] }) {
  const [queue, setQueue] = useState(initial);
  const [flipped, setFlipped] = useState(false);
  const [done, setDone] = useState(0);
  const [busy, setBusy] = useState(false);
  const card = queue[0];

  const grade = useCallback(async (g: Grade) => {
    if (!card || busy || !flipped) return;
    setBusy(true);
    const r = await fetch("/api/words/review", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ word_id: card.id, grade: g }) }).catch(() => null);
    setBusy(false);
    if (!r?.ok) return;
    setFlipped(false);
    // "Again" puts the card back at the end of this session.
    setQueue((q) => (g === 0 ? [...q.slice(1), { ...q[0], srs: { ...q[0].srs, repetitions: 0, interval_days: 0, lapses: q[0].srs.lapses + 1 } }] : q.slice(1)));
    if (g !== 0) setDone((d) => d + 1);
  }, [card, busy, flipped]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === "INPUT") return;
      if (e.key === " " || e.key === "Enter") { e.preventDefault(); setFlipped((f) => !f); }
      if (["1", "2", "3", "4"].includes(e.key)) grade((Number(e.key) - 1) as Grade);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [grade]);

  if (!card) return (
    <div className="card animate-pop text-center">
      <div className="text-5xl">🎉</div>
      <p className="mt-2 text-lg font-semibold">{done ? `أحسنت! راجعت ${done} كلمة.` : "لا توجد كلمات مستحقة للمراجعة الآن."}</p>
      <p className="text-sm text-slate-500">ستظهر الكلمات هنا عندما يحين موعد مراجعتها.</p>
      <div className="mt-4 flex justify-center gap-2"><Link href="/words" className="btn-primary">أضف كلمات جديدة</Link><Link href="/my-words?tab=list" className="btn-ghost">قائمة كلماتي</Link></div>
    </div>
  );
  const total = done + queue.length;
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3 text-sm text-slate-500">
        <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800"><div className="h-full bg-green-500 transition-[width] duration-500" style={{ width: `${(done / total) * 100}%` }} /></div>
        <span>{done} / {total}</span>
      </div>
      <div className={`flip mx-auto h-80 max-w-xl cursor-pointer select-none ${flipped ? "flipped" : ""}`} onClick={() => { if (!flipped) playPronunciation(card.word, "uk", card.audio_uk); setFlipped(!flipped); }}
        role="button" tabIndex={0} aria-label={flipped ? "اقلب للوجه الأمامي" : "اقلب لرؤية المعنى"}>
        <div className="flip-inner" key={card.id + card.srs.lapses}>
          <div className="flip-face card flex flex-col items-center justify-center gap-2 text-center">
            <span className="badge bg-slate-100 dark:bg-slate-800">{card.level} · {card.posAr}</span>
            <div dir="ltr" className="text-4xl font-bold">{card.word}</div>
            {card.ipa_uk && <div dir="ltr" className="text-slate-500">{card.ipa_uk}</div>}
            <p className="mt-4 text-sm text-slate-400">اضغط أو اضغط مسافة لرؤية المعنى</p>
          </div>
          <div className="flip-face flip-back card flex flex-col items-center justify-center gap-3 text-center">
            <div dir="ltr" className="text-2xl font-bold">{card.word}</div>
            <div className="text-2xl font-semibold text-brand-700 dark:text-brand-100">{card.meaning_ar}</div>
            {card.example_en && <p dir="ltr" className="text-sm">{card.example_en}</p>}
            {card.example_ar && <p className="text-sm text-slate-500">{card.example_ar}</p>}
            <div className="flex gap-2" onClick={(e) => e.stopPropagation()}>
              <PlayButton text={card.word} accent="uk" path={card.audio_uk} /><PlayButton text={card.word} accent="us" path={card.audio_us} />
            </div>
          </div>
        </div>
      </div>
      <div className={`mx-auto grid max-w-xl grid-cols-4 gap-2 transition-opacity duration-300 ${flipped ? "opacity-100" : "pointer-events-none opacity-30"}`}>
        {([0, 1, 2, 3] as Grade[]).map((g) => (
          <button key={g} disabled={busy || !flipped} onClick={() => grade(g)} className={`btn flex-col !gap-0 py-2 text-white ${GRADE_STYLE[g]}`}>
            <span>{GRADE_LABELS[g]}</span><span className="text-[11px] opacity-80">{previewLabel(card.srs, g)}</span>
          </button>
        ))}
      </div>
      <p className="text-center text-xs text-slate-400">اختصارات: مسافة للقلب · 1 مرة أخرى · 2 صعب · 3 جيد · 4 سهل</p>
    </div>
  );
}
