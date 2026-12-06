"use client";
import { useState } from "react";
type Res = { total: number; created: number; results: { row: number; email: string; ok: boolean; error?: string; password?: string }[] };

export function ImportForm() {
  const [res, setRes] = useState<Res | null>(null);
  const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); setBusy(true); setErr(""); setRes(null);
    const r = await fetch("/api/admin/import", { method: "POST", body: new FormData(e.currentTarget) });
    const j = await r.json().catch(() => ({})); setBusy(false);
    if (!r.ok) setErr(j.error ?? "خطأ"); else setRes(j);
  }
  function download() {
    if (!res) return;
    const csv = "row,email,ok,error,password\n" + res.results.map((r) => [r.row, r.email, r.ok, r.error ?? "", r.password ?? ""].map((x) => `"${String(x).replace(/"/g, '""')}"`).join(",")).join("\n");
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(["\uFEFF" + csv], { type: "text/csv" })); a.download = "import-results.csv"; a.click();
  }
  return (
    <div className="space-y-4">
      <form onSubmit={submit} className="card flex flex-wrap items-center gap-3">
        <input type="file" name="file" accept=".csv,text/csv" required className="text-sm" />
        <button className="btn-primary" disabled={busy}>{busy ? "جارٍ الاستيراد..." : "📥 استيراد"}</button>
      </form>
      {err && <div className="card text-red-600">{err}</div>}
      {res && (
        <div className="card">
          <div className="mb-2 flex items-center justify-between"><b>تم إنشاء {res.created} من {res.total}</b><button onClick={download} className="btn-ghost">تنزيل النتائج</button></div>
          <ul className="max-h-96 space-y-1 overflow-auto text-sm">{res.results.map((r) => (
            <li key={r.row} className={r.ok ? "text-green-700 dark:text-green-400" : "text-red-600"}>
              صف {r.row}: <span dir="ltr">{r.email}</span> — {r.ok ? "تم" : r.error}{r.password && <> · كلمة المرور: <code dir="ltr">{r.password}</code></>}
            </li>))}</ul>
        </div>
      )}
    </div>
  );
}
