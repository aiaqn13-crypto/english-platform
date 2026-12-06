"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { deviceLabel, getFingerprint } from "@/lib/fingerprint";

export function LoginForm() {
  const params = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(params.get("reason") === "expired" ? "انتهت جلستك أو تم تسجيل الدخول من جهاز آخر" : "");
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setLoading(true); setError("");
    try {
      const r = await fetch("/api/auth/login", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, fingerprint: await getFingerprint(), deviceLabel: deviceLabel() }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { setError(j.error ?? "تعذر تسجيل الدخول"); return; }
      window.location.href = "/";
    } finally { setLoading(false); }
  }

  return (
    <form onSubmit={submit} className="card w-full max-w-sm space-y-4">
      <div className="text-center">
        <div className="text-4xl">🎓</div>
        <h1 className="mt-2 text-xl font-bold">تسجيل الدخول</h1>
        <p className="text-sm text-slate-500">منصة تعلم الإنجليزية</p>
      </div>
      <div><label className="label">البريد الإلكتروني</label><input className="input" dir="ltr" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></div>
      <div><label className="label">كلمة المرور</label><input className="input" dir="ltr" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} /></div>
      {error && <div className="rounded-xl bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">{error}</div>}
      <button className="btn-primary w-full" disabled={loading}>{loading ? "جارٍ الدخول..." : "دخول"}</button>
      <p className="text-center text-sm text-slate-500">ليس لديك حساب؟ <Link href="/request-account" className="text-brand-600 hover:underline">اطلب حساباً</Link></p>
    </form>
  );
}
