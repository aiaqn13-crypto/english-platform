import Link from "next/link";
import { requireUser } from "@/lib/session";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { PAGE_SIZE, POS_AR, WORD_LEVELS, savedIds, searchWords } from "@/lib/words";
import { WordCard, levelClass } from "@/components/words/WordCard";

export const dynamic = "force-dynamic";
const POS_FILTERS = ["noun", "verb", "adjective", "adverb", "preposition", "pronoun", "conjunction", "determiner"];

export default async function WordsPage({ searchParams }: { searchParams: Promise<{ level?: string; q?: string; pos?: string; page?: string }> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const level = (WORD_LEVELS as readonly string[]).includes(sp.level ?? "") ? sp.level! : "";
  const pos = POS_FILTERS.includes(sp.pos ?? "") ? sp.pos! : "";
  const q = (sp.q ?? "").slice(0, 40);
  const page = Math.max(1, Math.min(500, parseInt(sp.page ?? "1", 10) || 1));
  const [{ words, total }, { data: counts }] = await Promise.all([
    searchWords({ level, q, pos, page }),
    supabaseAdmin().rpc("word_level_counts"),
  ]);
  const saved = await savedIds(user.id, words.map((w) => w.id));
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const countMap = new Map(((counts ?? []) as { level: string; n: number }[]).map((c) => [c.level, Number(c.n)]));
  const all = [...countMap.values()].reduce((a, b) => a + b, 0);
  const href = (o: Record<string, string | number | undefined>) => {
    const p = new URLSearchParams();
    const m = { level, q, pos, page: 1, ...o };
    Object.entries(m).forEach(([k, v]) => { if (v && !(k === "page" && v === 1)) p.set(k, String(v)); });
    const s = p.toString(); return s ? `/words?${s}` : "/words";
  };
  const chip = (on: boolean) => `badge !px-3 !py-1.5 text-sm transition-colors ${on ? "bg-brand-600 text-white" : "bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700"}`;

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">🔤 الكلمات</h1>
          <p className="text-sm text-slate-500">قائمة Oxford 3000 مرتبة حسب المستوى والأهمية — {all.toLocaleString("ar")} كلمة.</p>
        </div>
        <Link href="/my-words" className="btn-ghost text-sm">⭐ كلماتي والمراجعة</Link>
      </div>

      <form action="/words" className="card flex flex-col gap-3 sm:flex-row sm:items-center">
        {level && <input type="hidden" name="level" value={level} />}
        {pos && <input type="hidden" name="pos" value={pos} />}
        <input name="q" defaultValue={q} placeholder="ابحث بالإنجليزية أو بالعربية…" className="input flex-1" autoComplete="off" />
        <button className="btn-primary">بحث</button>
        {(q || level || pos) && <Link href="/words" className="btn-ghost">مسح</Link>}
      </form>

      <div className="flex flex-wrap gap-2">
        <Link href={href({ level: "" })} className={chip(!level)}>الكل</Link>
        {WORD_LEVELS.filter((l) => countMap.has(l)).map((l) => (
          <Link key={l} href={href({ level: l })} className={chip(level === l)}>{l} <span className="opacity-70">({countMap.get(l)})</span></Link>
        ))}
      </div>
      <div className="flex flex-wrap gap-1.5 text-xs">
        <Link href={href({ pos: "" })} className={chip(!pos)}>كل الأنواع</Link>
        {POS_FILTERS.map((p) => <Link key={p} href={href({ pos: p })} className={chip(pos === p)}>{POS_AR[p]}</Link>)}
      </div>

      <div className="text-sm text-slate-500">{total.toLocaleString("ar")} نتيجة{level && <> · <span className={`badge ${levelClass(level)}`}>{level}</span></>}</div>

      {words.length ? (
        <div key={`${level}-${pos}-${q}-${page}`} className="stagger grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {words.map((w) => <WordCard key={w.id} w={{ ...w, posAr: POS_AR[w.pos ?? ""] ?? (w.pos ?? ""), saved: saved.has(w.id) }} />)}
        </div>
      ) : (
        <div className="card text-center text-slate-500">لا توجد كلمات مطابقة.{!all && " (لم تُستورد قائمة الكلمات بعد — راجع CHANGES-batch1.md)"}</div>
      )}

      {pages > 1 && (
        <nav className="flex items-center justify-center gap-2" aria-label="الصفحات">
          {page > 1 ? <Link href={href({ page: page - 1 })} className="btn-ghost">→ السابق</Link> : <span className="btn-ghost opacity-40">→ السابق</span>}
          <span className="text-sm text-slate-500">صفحة {page} من {pages}</span>
          {page < pages ? <Link href={href({ page: page + 1 })} className="btn-ghost">التالي ←</Link> : <span className="btn-ghost opacity-40">التالي ←</span>}
        </nav>
      )}
    </div>
  );
}
