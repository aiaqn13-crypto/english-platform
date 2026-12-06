"use client";
import { useState } from "react";
import Link from "next/link";
import type { ExResponse, PublicExercise } from "@/lib/exercise-types";
import { ExerciseView } from "./ExerciseView";

type Result = { score: number; passed?: boolean; pass?: number; placed?: string; unlocked?: string | null; awarded?: number; error?: string };

/** Answers are collected locally and graded on the server in one request. */
export function TestRunner({ kind, level, questions }: { kind: "placement" | "level"; level?: string; questions: PublicExercise[] }) {
  const [i, setI] = useState(0);
  const [answers, setAnswers] = useState<Record<string, ExResponse>>({});
  const [cur, setCur] = useState<ExResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<Result | null>(null);
  const q = questions[i];

  const submit = async (all: Record<string, ExResponse>, k: string = kind) => {
    setBusy(true);
    const r = await fetch("/api/test/submit", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind: k, level, responses: all }) });
    setBusy(false);
    const body = await r.json().catch(() => ({}));
    setRes(r.ok ? body : { score: 0, error: body.error ?? "error" });
  };
  const next = () => {
    const all = cur === null || !q ? answers : { ...answers, [q.id]: cur };
    setAnswers(all); setCur(null);
    if (i + 1 < questions.length) setI(i + 1); else submit(all);
  };

  if (res) {
    if (res.error) return <div className="card text-center text-red-600">تعذّر حفظ الاختبار ({res.error}). <Link className="underline" href="/lessons">العودة</Link></div>;
    if (kind === "placement") return (
      <div className="card text-center">
        <div className="text-5xl">🧭</div>
        <h3 className="mt-2 text-xl font-bold">مستواك المبدئي: {res.placed}</h3>
        <p className="text-slate-500">نتيجتك {res.score}%. ابدأ الآن بدروس هذا المستوى.</p>
        <Link href="/lessons" className="btn-primary mt-4">ابدأ الدروس</Link>
      </div>
    );
    return (
      <div className="card text-center">
        <div className="text-5xl">{res.passed ? "🎓" : "📚"}</div>
        <h3 className="mt-2 text-xl font-bold">{res.passed ? "مبروك! نجحت في الاختبار" : "لم تجتز الاختبار هذه المرة"}</h3>
        <p className="text-slate-500">نتيجتك {res.score}% (المطلوب {res.pass}%)</p>
        {res.unlocked && <p className="mt-1 text-green-600">🔓 تم فتح المستوى {res.unlocked}</p>}
        {!!res.awarded && <p className="text-amber-600">+{res.awarded} ⭐</p>}
        <Link href="/lessons" className="btn-primary mt-4">العودة للدروس</Link>
      </div>
    );
  }
  return (
    <div className="space-y-3">
      {q ? (
        <div className="card">
          <div className="mb-3 flex items-center justify-between text-sm text-slate-500">
            <span>سؤال {i + 1} من {questions.length}</span>
            <div className="h-2 w-40 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800"><div className="h-full bg-brand-600" style={{ width: `${(i / questions.length) * 100}%` }} /></div>
          </div>
          <ExerciseView key={q.id} ex={q} onChange={setCur} />
          <div className="mt-4 flex justify-between">
            <button onClick={next} disabled={busy} className="btn-ghost">{kind === "placement" ? "لا أعرف" : "تخطّي"}</button>
            <button onClick={next} disabled={busy || cur === null} className="btn-primary">{i + 1 < questions.length ? "التالي" : "إنهاء الاختبار"}</button>
          </div>
        </div>
      ) : <div className="card">لا توجد أسئلة متاحة حالياً.</div>}
      {kind === "placement" && (
        <button onClick={() => submit({}, "start_zero")} disabled={busy} className="text-sm text-slate-500 underline">أنا مبتدئ تماماً — ابدأ من الصفر (A0) بدون اختبار</button>
      )}
    </div>
  );
}
