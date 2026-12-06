"use client";
import { useRef, useState } from "react";
import Link from "next/link";
import type { ExResponse, PublicExercise } from "@/lib/exercise-types";
import { EX_LABEL } from "@/lib/exercise-types";
import { ExerciseView } from "./ExerciseView";

type Feedback = { correct: boolean; solution: string; explanation?: string | null; awarded: number };
type Done = { score: number; passed: boolean; pass: number; awarded: number; goal_achieved?: boolean; new_badges?: string[] };

export function LessonPlayer({ lessonId, exercises, nextHref }: { lessonId: string; exercises: PublicExercise[]; nextHref: string }) {
  const [i, setI] = useState(0);
  const [resp, setResp] = useState<ExResponse | null>(null);
  const [fb, setFb] = useState<Feedback | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<Done | null>(null);
  const [err, setErr] = useState("");
  const [key, setKey] = useState(0);
  const started = useRef(Date.now());
  const ex = exercises[i];

  const check = async () => {
    if (resp === null || !ex) return;
    setBusy(true); setErr("");
    const r = await fetch("/api/learn/exercise", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ exerciseId: ex.id, response: resp }) });
    setBusy(false);
    if (!r.ok) { setErr("تعذّر التحقق، حاول مرة أخرى."); return; }
    setFb(await r.json());
  };
  const finish = async () => {
    setBusy(true);
    const minutes = Math.round((Date.now() - started.current) / 60000);
    const r = await fetch("/api/learn/lesson-complete", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ lessonId, minutes }) });
    setBusy(false);
    if (!r.ok) { setErr("تعذّر حفظ التقدم."); return; }
    setDone(await r.json());
  };
  const next = () => {
    setFb(null); setResp(null); setKey((k) => k + 1);
    if (i + 1 < exercises.length) setI(i + 1); else finish();
  };
  const retry = () => { setDone(null); setI(0); setFb(null); setResp(null); setKey((k) => k + 1); started.current = Date.now(); };

  if (done) return (
    <div className="card text-center">
      <div className="text-5xl">{done.passed ? "🎉" : "💪"}</div>
      <h3 className="mt-2 text-xl font-bold">{done.passed ? "أحسنت! أكملت الدرس" : "قريب! حاول مرة أخرى"}</h3>
      <p className="mt-1 text-slate-500">نتيجتك {done.score}% (المطلوب {done.pass}%)</p>
      {done.awarded > 0 && <p className="mt-1 text-amber-600">+{done.awarded} نقطة ⭐</p>}
      {done.goal_achieved && <p className="mt-1 text-green-600">✅ حققت هدفك اليومي!</p>}
      {!!done.new_badges?.length && <p className="mt-1">🏅 شارة جديدة! شاهدها في صفحة تقدمي</p>}
      <div className="mt-4 flex justify-center gap-2">
        {done.passed ? <Link href={nextHref} className="btn-primary">الدرس التالي ←</Link> : null}
        <button onClick={retry} className="btn-ghost">إعادة التمارين</button>
      </div>
    </div>
  );
  if (!ex) return (
    <div className="card text-center">
      <p className="mb-3">لا توجد تمارين في هذا الدرس.</p>
      <button onClick={finish} disabled={busy} className="btn-primary">إنهاء الدرس</button>
    </div>
  );
  return (
    <div className="card">
      <div className="mb-3 flex items-center justify-between text-sm text-slate-500">
        <span>تمرين {i + 1} من {exercises.length} · {EX_LABEL[ex.type]}</span>
        <div className="h-2 w-40 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800"><div className="h-full bg-brand-600" style={{ width: `${(i / exercises.length) * 100}%` }} /></div>
      </div>
      <ExerciseView key={`${ex.id}-${key}`} ex={ex} disabled={!!fb} onChange={setResp} />
      {err && <p className="mt-3 text-sm text-red-600">{err}</p>}
      {fb && (
        <div className={`mt-4 rounded-xl p-3 text-sm ${fb.correct ? "bg-green-50 text-green-800 dark:bg-green-900/30 dark:text-green-200" : "bg-red-50 text-red-800 dark:bg-red-900/30 dark:text-red-200"}`}>
          <b>{fb.correct ? "✔ إجابة صحيحة" : "✘ إجابة خاطئة"}</b>{fb.awarded > 0 && ` · +${fb.awarded} ⭐`}
          {!fb.correct && fb.solution && <div className="mt-1">الصحيح: <span dir="ltr">{fb.solution}</span></div>}
          {fb.explanation && <div className="mt-1">{fb.explanation}</div>}
        </div>
      )}
      <div className="mt-4 flex justify-end">
        {fb ? <button onClick={next} disabled={busy} className="btn-primary">{i + 1 < exercises.length ? "التالي" : "إنهاء الدرس"}</button>
            : <button onClick={check} disabled={busy || resp === null} className="btn-primary">تحقّق</button>}
      </div>
    </div>
  );
}
