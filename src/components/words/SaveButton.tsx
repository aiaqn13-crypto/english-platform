"use client";
import { useState } from "react";

export function SaveButton({ wordId, initial }: { wordId: string; initial: boolean }) {
  const [saved, setSaved] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(false);
  const toggle = async () => {
    setBusy(true); setErr(false);
    const want = !saved; setSaved(want);
    const r = await fetch("/api/words/my", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ word_id: wordId, add: want }) }).catch(() => null);
    if (!r?.ok) { setSaved(!want); setErr(true); }
    setBusy(false);
  };
  return (
    <button type="button" onClick={toggle} disabled={busy} aria-pressed={saved}
      className={`btn !px-3 !py-1.5 text-xs ${saved ? "bg-amber-100 text-amber-800 hover:bg-amber-200 dark:bg-amber-500/20 dark:text-amber-200" : "bg-brand-600 text-white hover:bg-brand-700"}`}>
      <span key={String(saved)} className="animate-pop">{saved ? "⭐ في كلماتي" : "＋ أضف إلى كلماتي"}</span>
      {err && <span className="text-red-200">!</span>}
    </button>
  );
}
