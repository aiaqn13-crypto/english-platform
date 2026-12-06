"use client";
import Link from "next/link";
import { useState } from "react";

export default function RequestAccountPage() {
  const [f, setF] = useState({ fullName: "", email: "", phone: "", password: "", note: "" });
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setLoading(true); setError("");
    const r = await fetch("/api/request-account", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(f) });
    const j = await r.json().catch(() => ({}));
    setLoading(false);
    if (!r.ok) setError(j.error ?? "حدث خطأ"); else setDone(true);
  }

  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      {done ? (
        <div className="card max-w-sm text-center">
          <div className="text-4xl">⏳</div>
          <h1 className="mt-2 text-xl font-bold">تم استلام طلبك</h1>
          <p className="mt-2 text-sm text-slate-500">حسابك الآن بانتظار موافقة الإدارة. ستتمكن من الدخول بعد التفعيل.</p>
          <Link href="/login" className="btn-primary mt-4">العودة لتسجيل الدخول</Link>
        </div>
      ) : (
        <form onSubmit={submit} className="card w-full max-w-sm space-y-3">
          <h1 className="text-center text-xl font-bold">طلب حساب جديد</h1>
          <div><label className="label">الاسم الكامل</label><input className="input" required value={f.fullName} onChange={set("fullName")} /></div>
          <div><label className="label">البريد الإلكتروني</label><input className="input" dir="ltr" type="email" required value={f.email} onChange={set("email")} /></div>
          <div><label className="label">رقم الجوال (اختياري)</label><input className="input" dir="ltr" value={f.phone} onChange={set("phone")} /></div>
          <div><label className="label">كلمة المرور</label><input className="input" dir="ltr" type="password" minLength={8} required value={f.password} onChange={set("password")} /></div>
          <div><label className="label">ملاحظة (اختياري)</label><textarea className="input" rows={2} value={f.note} onChange={set("note")} /></div>
          {error && <div className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</div>}
          <button className="btn-primary w-full" disabled={loading}>{loading ? "جارٍ الإرسال..." : "إرسال الطلب"}</button>
          <p className="text-center text-sm"><Link href="/login" className="text-brand-600 hover:underline">لدي حساب بالفعل</Link></p>
        </form>
      )}
    </div>
  );
}
