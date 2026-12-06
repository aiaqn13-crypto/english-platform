import Link from "next/link";
import { requireUser } from "@/lib/session";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { POS_AR, WORD_COLS, myWordsSummary, type WordRow } from "@/lib/words";
import { ReviewSession, type ReviewCard } from "@/components/words/ReviewSession";
import { WordCard } from "@/components/words/WordCard";

export const dynamic = "force-dynamic";
const REVIEW_LIMIT = 50;

export default async function MyWordsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const user = await requireUser();
  const tab = (await searchParams).tab === "list" ? "list" : "review";
  const db = supabaseAdmin();
  const summary = await myWordsSummary(user.id);
  let cards: ReviewCard[] = [];
  let list: (WordRow & { due_at: string })[] = [];
  if (tab === "review") {
    const { data } = await db.from("user_words").select(`ease, interval_days, repetitions, lapses, due_at, words!inner(${WORD_COLS})`)
      .eq("user_id", user.id).lte("due_at", new Date().toISOString()).order("due_at").limit(REVIEW_LIMIT);
    cards = (data ?? []).map((r) => {
      const w = r.words as unknown as WordRow;
      return { ...w, posAr: POS_AR[w.pos ?? ""] ?? (w.pos ?? ""), srs: { ease: r.ease, interval_days: r.interval_days, repetitions: r.repetitions, lapses: r.lapses } };
    });
  } else {
    const { data } = await db.from("user_words").select(`due_at, words!inner(${WORD_COLS})`).eq("user_id", user.id).order("added_at", { ascending: false }).limit(200);
    list = (data ?? []).map((r) => ({ ...(r.words as unknown as WordRow), due_at: r.due_at }));
  }
  const tabCls = (on: boolean) => `rounded-lg px-4 py-1.5 text-sm transition-colors ${on ? "bg-white font-semibold shadow-sm dark:bg-slate-700" : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"}`;
  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <h1 className="text-2xl font-bold">⭐ كلماتي</h1>
      <div className="stagger grid gap-3 sm:grid-cols-3">
        <div className="card"><div className="text-sm text-slate-500">كل كلماتي</div><div className="mt-1 text-3xl font-bold">{summary.total}</div></div>
        <div className="card"><div className="text-sm text-slate-500">مستحقة للمراجعة الآن</div><div className="mt-1 text-3xl font-bold text-amber-600">🔁 {summary.due}</div></div>
        <div className="card"><div className="text-sm text-slate-500">محفوظة جيداً (+21 يوم)</div><div className="mt-1 text-3xl font-bold text-green-600">✅ {summary.learned}</div></div>
      </div>
      <div className="inline-flex rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
        <Link href="/my-words" className={tabCls(tab === "review")}>جلسة المراجعة</Link>
        <Link href="/my-words?tab=list" className={tabCls(tab === "list")}>قائمة كلماتي</Link>
      </div>
      {!summary.total ? (
        <div className="card text-center">
          <div className="text-5xl">📭</div>
          <p className="mt-2">لم تضف أي كلمة بعد.</p>
          <Link href="/words" className="btn-primary mt-4">تصفّح الكلمات وأضف ما تريد</Link>
        </div>
      ) : tab === "review" ? (
        <ReviewSession cards={cards} />
      ) : (
        <div className="stagger grid gap-3 sm:grid-cols-2">
          {list.map((w) => <WordCard key={w.id} w={{ ...w, posAr: POS_AR[w.pos ?? ""] ?? (w.pos ?? ""), saved: true }} />)}
        </div>
      )}
    </div>
  );
}
