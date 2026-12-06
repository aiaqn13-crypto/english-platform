import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/session";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { getUserLevels, highestUnlocked, levelLessons } from "@/lib/learning";
import { LEVEL_CODES, type LevelCode } from "@/lib/exercise-types";

const KIND_ICON: Record<string, string> = { grammar: "📘", vocab: "🔤", reading: "📖", listening: "🎧", writing: "✍️", speaking: "🎤", phonics: "🔊", test: "📝" };

export default async function LessonsPage({ searchParams }: { searchParams: Promise<{ level?: string; locked?: string }> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const levels = await getUserLevels(user.id);
  if (!levels.length) redirect("/lessons/placement");
  const unlocked = new Set(levels.map((l) => l.level));
  const passed = new Set(levels.filter((l) => l.passed_at).map((l) => l.level));
  const current = highestUnlocked(levels)!;
  const sel = (LEVEL_CODES.includes(sp.level as LevelCode) && unlocked.has(sp.level as LevelCode) ? sp.level : current) as LevelCode;
  const [{ data: allLevels }, data, { data: test }] = await Promise.all([
    supabaseAdmin().from("levels").select("code, title_ar").order("sort_order"),
    levelLessons(user.id, sel),
    supabaseAdmin().from("level_tests").select("title_ar, pass_score").eq("level", sel).eq("published", true).maybeSingle(),
  ]);
  const allDone = !!data && data.total > 0 && data.completed === data.total;

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <h1 className="text-2xl font-bold">📘 الدروس</h1>
      {sp.locked && <div className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-900/30 dark:text-amber-200">هذا الدرس مقفل. أكمل الدروس السابقة أولاً.</div>}
      <div className="flex flex-wrap gap-2">
        {(allLevels ?? []).map((l) => {
          const open = unlocked.has(l.code);
          const cls = `rounded-xl border px-3 py-2 text-sm ${l.code === sel ? "border-brand-500 bg-brand-50 font-bold dark:bg-brand-700/20" : "border-slate-300 dark:border-slate-700"} ${open ? "" : "opacity-50"}`;
          return open
            ? <Link key={l.code} href={`/lessons?level=${l.code}`} className={cls}>{passed.has(l.code) ? "✅" : "📖"} {l.code} · {l.title_ar}</Link>
            : <span key={l.code} className={cls} title="اجتز اختبار المستوى السابق لفتحه">🔒 {l.code} · {l.title_ar}</span>;
        })}
      </div>
      {data && (
        <div className="card">
          <div className="flex items-center justify-between"><div><b>{data.level.code} — {data.level.title_ar}</b>
            <div className="text-sm text-slate-500">{data.level.description_ar}</div></div>
            <div className="text-sm">{data.completed} / {data.total} درس</div></div>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
            <div className="h-full bg-brand-600" style={{ width: `${data.total ? (data.completed / data.total) * 100 : 0}%` }} /></div>
        </div>
      )}
      {data?.units.map((u, ui) => (
        <div key={u.id} className="card">
          <h2 className="font-semibold">الوحدة {ui + 1}: {u.title_ar} {u.title_en && <span className="text-sm font-normal text-slate-500" dir="ltr">({u.title_en})</span>}</h2>
          {u.description_ar && <p className="text-sm text-slate-500">{u.description_ar}</p>}
          <ul className="mt-3 space-y-2">
            {u.lessons.map((l) => (
              <li key={l.id}>
                {l.unlocked ? (
                  <Link href={`/lessons/${l.id}`} className="flex items-center justify-between rounded-xl bg-slate-100 p-3 hover:bg-brand-50 dark:bg-slate-800 dark:hover:bg-brand-700/20">
                    <span>{l.done ? "✅" : KIND_ICON[l.kind] ?? "📘"} {l.title_ar}</span>
                    <span className="text-xs text-slate-500">{l.best != null ? `${Math.round(l.best)}% · ` : ""}{l.est_minutes} د</span>
                  </Link>
                ) : (
                  <div className="flex items-center justify-between rounded-xl bg-slate-100 p-3 opacity-50 dark:bg-slate-800"><span>🔒 {l.title_ar}</span><span className="text-xs">{l.est_minutes} د</span></div>
                )}
              </li>
            ))}
            {u.lessons.length === 0 && <li className="text-sm text-slate-500">لا توجد دروس بعد.</li>}
          </ul>
        </div>
      ))}
      {data && data.units.length === 0 && <div className="card text-center text-slate-500">لم يُضف محتوى لهذا المستوى بعد.</div>}
      {test && (
        <div className="card flex flex-wrap items-center justify-between gap-2">
          <div><b>📝 {test.title_ar}</b><div className="text-sm text-slate-500">
            {passed.has(sel) ? "✅ اجتزت هذا الاختبار" : allDone ? `جاهز! النجاح يتطلب ${test.pass_score}% ويفتح المستوى التالي.` : "يُفتح بعد إكمال كل دروس المستوى."}</div></div>
          {allDone && !passed.has(sel) && <Link href={`/lessons/test/${sel}`} className="btn-primary">ابدأ الاختبار</Link>}
          {allDone && passed.has(sel) && <Link href={`/lessons/test/${sel}`} className="btn-ghost">إعادة الاختبار</Link>}
        </div>
      )}
    </div>
  );
}
