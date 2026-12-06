"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

type Item = { id: string; kind: string; title_ar: string; minutes: number; href: string | null; done_at: string | null };
export function PlanChecklist({ items, icons }: { items: Item[]; icons: Record<string, string> }) {
  const router = useRouter();
  const [state, setState] = useState(() => Object.fromEntries(items.map((i) => [i.id, !!i.done_at])));
  const [busy, setBusy] = useState<string | null>(null);
  const toggle = async (id: string) => {
    const done = !state[id];
    setBusy(id); setState({ ...state, [id]: done });
    const r = await fetch("/api/plan/item", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, done }) });
    setBusy(null);
    if (!r.ok) setState((s) => ({ ...s, [id]: !done }));
    router.refresh();
  };
  return (
    <ul className="space-y-2">
      {items.map((i) => (
        <li key={i.id} className={`flex items-center gap-3 rounded-xl border p-3 ${state[i.id] ? "border-green-300 bg-green-50 dark:border-green-800 dark:bg-green-900/20" : "border-slate-200 dark:border-slate-800"}`}>
          <button onClick={() => toggle(i.id)} disabled={busy === i.id} aria-label="تم"
            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 ${state[i.id] ? "border-green-600 bg-green-600 text-white" : "border-slate-400"}`}>{state[i.id] ? "✓" : ""}</button>
          <span className="text-2xl">{icons[i.kind] ?? "📌"}</span>
          <div className="flex-1"><div className={`font-medium ${state[i.id] ? "line-through opacity-60" : ""}`}>{i.title_ar}</div>
            <div className="text-xs text-slate-500">{i.minutes} دقيقة</div></div>
          {i.href && <Link href={i.href} className="btn-ghost px-3 py-1 text-xs">ابدأ</Link>}
        </li>
      ))}
    </ul>
  );
}
