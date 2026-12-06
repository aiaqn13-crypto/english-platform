"use client";
import { useState } from "react";
import { EX_LABEL, EX_TYPES } from "@/lib/exercise-types";

type V = Record<string, string>;
/** No-code exercise editor: shows only the fields relevant to the chosen type. */
export function ExerciseFields({ v }: { v?: V }) {
  const [type, setType] = useState(v?.type ?? "mcq");
  const val = (k: string) => v?.[k] ?? "";
  return (
    <div className="grid gap-3 md:grid-cols-2">
      <div><label className="label">نوع التمرين</label>
        <select name="type" value={type} onChange={(e) => setType(e.target.value)} className="input">
          {EX_TYPES.map((t) => <option key={t} value={t}>{EX_LABEL[t]}</option>)}</select></div>
      {type === "mcq" && <>
        <div className="md:col-span-2"><label className="label">السؤال</label><input name="question" defaultValue={val("question")} className="input" dir="auto" required /></div>
        <div><label className="label">الخيارات (خيار في كل سطر)</label><textarea name="options" defaultValue={val("options")} rows={4} className="input" dir="auto" required /></div>
        <div><label className="label">رقم الإجابة الصحيحة (1، 2، 3…)</label><input name="correct" type="number" min={1} defaultValue={val("correct") || "1"} className="input" /></div>
      </>}
      {type === "gap" && <>
        <div className="md:col-span-2"><label className="label">النص — ضع ___ مكان الفراغ</label><input name="text" defaultValue={val("text")} className="input" dir="ltr" required /></div>
        <div><label className="label">تلميح (اختياري)</label><input name="hint" defaultValue={val("hint")} className="input" /></div>
        <div><label className="label">الإجابات المقبولة (واحدة في كل سطر)</label><textarea name="accept" defaultValue={val("accept")} rows={3} className="input" dir="ltr" required /></div>
      </>}
      {type === "order" && <>
        <div className="md:col-span-2"><label className="label">الجملة الصحيحة (ستُبعثر كلماتها تلقائياً)</label><input name="sentence" defaultValue={val("sentence")} className="input" dir="ltr" required /></div>
        <div><label className="label">الترجمة العربية (اختياري)</label><input name="translation_ar" defaultValue={val("translation_ar")} className="input" /></div>
        <div><label className="label">التعليمات</label><input name="instruction" defaultValue={val("instruction") || "رتّب الكلمات"} className="input" /></div>
      </>}
      {type === "match" && <>
        <div><label className="label">التعليمات</label><input name="instruction" defaultValue={val("instruction") || "صِل"} className="input" /></div>
        <div><label className="label">الأزواج (سطر لكل زوج: يسار = يمين)</label><textarea name="pairs" defaultValue={val("pairs")} rows={4} className="input" dir="auto" required placeholder={"cat = قطة\nbook = كتاب"} /></div>
      </>}
      {type === "dictation" && <>
        <div><label className="label">النص المنطوق</label><input name="say" defaultValue={val("say")} className="input" dir="ltr" /></div>
        <div><label className="label">مسار ملف الصوت في Storage (اختياري)</label><input name="audio" defaultValue={val("audio")} className="input" dir="ltr" placeholder="lessons/a0/cat.mp3" /></div>
        <div><label className="label">إجابات مقبولة إضافية (اختياري، سطر لكل إجابة)</label><textarea name="accept" defaultValue={val("accept")} rows={2} className="input" dir="ltr" /></div>
        <div><label className="label">تلميح (اختياري)</label><input name="hint" defaultValue={val("hint")} className="input" /></div>
      </>}
    </div>
  );
}
