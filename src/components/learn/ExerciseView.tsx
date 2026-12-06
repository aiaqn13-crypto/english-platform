"use client";
import { useEffect, useMemo, useState } from "react";
import type { ExResponse, PublicExercise } from "@/lib/exercise-types";

/** Renders one exercise and reports the current response (null = incomplete). */
export function ExerciseView({ ex, disabled, onChange }: { ex: PublicExercise; disabled?: boolean; onChange: (r: ExResponse | null) => void }) {
  switch (ex.type) {
    case "mcq": return <Mcq ex={ex} disabled={disabled} onChange={onChange} />;
    case "gap": return <Gap ex={ex} disabled={disabled} onChange={onChange} />;
    case "order": return <Order ex={ex} disabled={disabled} onChange={onChange} />;
    case "match": return <Match ex={ex} disabled={disabled} onChange={onChange} />;
    case "dictation": return <Dictation ex={ex} disabled={disabled} onChange={onChange} />;
    default: return <p className="text-sm text-slate-500">نوع تمرين غير مدعوم</p>;
  }
}
type P = { ex: PublicExercise; disabled?: boolean; onChange: (r: ExResponse | null) => void };

function Mcq({ ex, disabled, onChange }: P) {
  const [sel, setSel] = useState<number | null>(null);
  return (
    <div>
      <p className="mb-3 text-lg font-medium" dir="auto">{ex.question}</p>
      <div className="grid gap-2">
        {(ex.options ?? []).map((o, i) => (
          <button key={i} type="button" disabled={disabled} dir="auto"
            onClick={() => { setSel(i); onChange(i); }}
            className={`rounded-xl border p-3 text-right ${sel === i ? "border-brand-500 bg-brand-50 dark:bg-brand-700/20" : "border-slate-300 dark:border-slate-700"}`}>{o}</button>
        ))}
      </div>
    </div>
  );
}
function Gap({ ex, disabled, onChange }: P) {
  const [parts] = useState(() => (ex.text ?? "").split("___"));
  return (
    <div>
      <p className="mb-2 text-sm text-slate-500">املأ الفراغ{ex.hint ? ` (تلميح: ${ex.hint})` : ""}</p>
      <p className="flex flex-wrap items-center gap-2 text-lg" dir="ltr">
        <span>{parts[0]}</span>
        <input className="input w-40 text-center" disabled={disabled} autoComplete="off" autoCapitalize="off" spellCheck={false}
          onChange={(e) => onChange(e.target.value.trim() ? e.target.value : null)} />
        <span>{parts.slice(1).join("___")}</span>
      </p>
    </div>
  );
}
function Order({ ex, disabled, onChange }: P) {
  const tokens = useMemo(() => (ex.tokens ?? []).map((t, i) => ({ t, i })), [ex.tokens]);
  const [picked, setPicked] = useState<number[]>([]);
  const update = (n: number[]) => { setPicked(n); onChange(n.length === tokens.length ? n.map((i) => tokens[i].t) : null); };
  return (
    <div>
      <p className="mb-1 text-sm text-slate-500">{ex.instruction || "رتّب الكلمات"}</p>
      {ex.translation_ar && <p className="mb-3 font-medium">«{ex.translation_ar}»</p>}
      <div className="mb-3 flex min-h-12 flex-wrap gap-2 rounded-xl border border-dashed border-slate-300 p-2 dark:border-slate-700" dir="ltr">
        {picked.map((i, k) => (
          <button key={k} type="button" disabled={disabled} className="rounded-lg bg-brand-600 px-3 py-1 text-white"
            onClick={() => update(picked.filter((_, j) => j !== k))}>{tokens[i].t}</button>
        ))}
      </div>
      <div className="flex flex-wrap gap-2" dir="ltr">
        {tokens.map(({ t, i }) => !picked.includes(i) && (
          <button key={i} type="button" disabled={disabled} className="rounded-lg border border-slate-300 px-3 py-1 dark:border-slate-700"
            onClick={() => update([...picked, i])}>{t}</button>
        ))}
      </div>
    </div>
  );
}
function Match({ ex, disabled, onChange }: P) {
  const left = ex.left ?? []; const right = ex.right ?? [];
  const [pairs, setPairs] = useState<Record<string, string>>({});
  const [active, setActive] = useState<string | null>(null);
  const used = new Set(Object.values(pairs));
  const pick = (r: string) => {
    if (!active) return;
    const next = { ...pairs }; for (const k of Object.keys(next)) if (next[k] === r) delete next[k];
    next[active] = r; setPairs(next); setActive(null);
    onChange(Object.keys(next).length === left.length ? Object.entries(next) as [string, string][] : null);
  };
  return (
    <div>
      <p className="mb-3 text-sm text-slate-500">{ex.instruction || "صِل كل عنصر بما يناسبه"} — اختر من العمود الأول ثم الثاني</p>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-2">{left.map((l) => (
          <button key={l} type="button" disabled={disabled} dir="auto" onClick={() => setActive(l)}
            className={`w-full rounded-xl border p-2 ${active === l ? "border-brand-500 ring-2 ring-brand-100" : "border-slate-300 dark:border-slate-700"}`}>
            {l}{pairs[l] && <span className="mr-2 text-xs text-brand-600">← {pairs[l]}</span>}</button>
        ))}</div>
        <div className="space-y-2">{right.map((r) => (
          <button key={r} type="button" disabled={disabled || !active} dir="auto" onClick={() => pick(r)}
            className={`w-full rounded-xl border p-2 ${used.has(r) ? "border-green-500 bg-green-50 dark:bg-green-900/20" : "border-slate-300 dark:border-slate-700"}`}>{r}</button>
        ))}</div>
      </div>
    </div>
  );
}
function Dictation({ ex, disabled, onChange }: P) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => { setUrl(null); }, [ex.id]);
  const play = async () => {
    if (ex.audio) {
      let u = url;
      if (!u) {
        const r = await fetch(`/api/audio/sign?path=${encodeURIComponent(ex.audio)}`);
        if (r.ok) { u = (await r.json()).url as string; setUrl(u); }
      }
      if (u) { new Audio(u).play().catch(() => {}); return; }
    }
    // Fallback for sample content without a recorded file (real TTS audio arrives in phase 3).
    if (ex.say && "speechSynthesis" in window) {
      const s = new SpeechSynthesisUtterance(ex.say); s.lang = "en-US"; s.rate = 0.85; speechSynthesis.cancel(); speechSynthesis.speak(s);
    }
  };
  return (
    <div>
      <p className="mb-3 text-sm text-slate-500">استمع ثم اكتب ما تسمعه{ex.hint ? ` (${ex.hint})` : ""}</p>
      <button type="button" onClick={play} className="btn-ghost mb-3 text-lg">🔊 استمع</button>
      <input className="input" dir="ltr" disabled={disabled} autoComplete="off" autoCapitalize="off" spellCheck={false}
        onChange={(e) => onChange(e.target.value.trim() ? e.target.value : null)} placeholder="اكتب هنا…" />
    </div>
  );
}
