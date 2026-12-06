"use client";
import { useState } from "react";
import { playPronunciation, type Accent } from "./speak";

export function PlayButton({ text, accent, path, label, small }: { text: string; accent: Accent; path?: string | null; label?: string; small?: boolean }) {
  const [busy, setBusy] = useState(false);
  return (
    <button type="button" aria-label={`استمع (${accent === "uk" ? "بريطاني" : "أمريكي"})`}
      onClick={async (e) => { e.stopPropagation(); setBusy(true); await playPronunciation(text, accent, path); setBusy(false); }}
      className={`inline-flex items-center gap-1 rounded-full border border-slate-300 px-2.5 py-1 text-xs font-medium transition hover:border-brand-500 hover:bg-brand-50 active:scale-95 dark:border-slate-700 dark:hover:bg-brand-700/20 ${small ? "" : "min-w-[4.5rem] justify-center"}`}>
      <span className={busy ? "animate-pulse" : ""}>🔊</span>{label ?? (accent === "uk" ? "UK" : "US")}
    </button>
  );
}
