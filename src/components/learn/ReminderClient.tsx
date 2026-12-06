"use client";
import { useEffect, useState } from "react";

/** In-app / PWA reminder: while the app is open (or installed and running), shows a notification
 *  once per day after the chosen time if today's goal is not achieved yet. */
export function ReminderClient({ enabled, time, achieved, date }: { enabled: boolean; time: string; achieved: boolean; date: string }) {
  useEffect(() => {
    if (!enabled || achieved || typeof window === "undefined") return;
    const key = `reminded:${date}`;
    const tick = () => {
      const [h, m] = time.split(":").map(Number);
      const now = new Date();
      if (now.getHours() * 60 + now.getMinutes() < h * 60 + m) return;
      if (localStorage.getItem(key)) return;
      localStorage.setItem(key, "1");
      const title = "حان وقت الدراسة 📚"; const body = "لم تكمل هدفك اليومي بعد. خطتك بانتظارك!";
      if ("Notification" in window && Notification.permission === "granted") {
        navigator.serviceWorker?.getRegistration().then((reg) => {
          if (reg) reg.showNotification(title, { body, icon: "/icons/icon-192.png", tag: "daily-reminder", data: { url: "/today" } });
          else new Notification(title, { body, icon: "/icons/icon-192.png" });
        }).catch(() => {});
      } else {
        window.dispatchEvent(new CustomEvent("ep-reminder", { detail: body }));
      }
    };
    tick();
    const t = setInterval(tick, 60_000);
    return () => clearInterval(t);
  }, [enabled, time, achieved, date]);
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    const h = (e: Event) => setMsg((e as CustomEvent<string>).detail);
    window.addEventListener("ep-reminder", h);
    return () => window.removeEventListener("ep-reminder", h);
  }, []);
  if (!msg) return null;
  return (
    <div className="fixed bottom-4 left-4 z-50 max-w-sm rounded-2xl bg-brand-600 p-4 text-white shadow-lg">
      <div className="font-bold">حان وقت الدراسة 📚</div><div className="text-sm">{msg}</div>
      <div className="mt-2 flex gap-2"><a href="/today" className="rounded-lg bg-white/20 px-3 py-1 text-sm">خطتي اليوم</a>
        <button onClick={() => setMsg(null)} className="rounded-lg px-3 py-1 text-sm">إغلاق</button></div>
    </div>
  );
}

export function NotifyPermission() {
  const [state, setState] = useState<string>("default");
  useEffect(() => { setState("Notification" in window ? Notification.permission : "unsupported"); }, []);
  if (state === "unsupported") return <p className="text-xs text-slate-500">المتصفح لا يدعم الإشعارات؛ سيظهر التذكير داخل المنصة.</p>;
  if (state === "granted") return <p className="text-xs text-green-600">✔ إشعارات الجهاز مفعّلة.</p>;
  return (
    <button type="button" className="btn-ghost text-xs" onClick={() => Notification.requestPermission().then(setState)}>
      🔔 السماح بإشعارات الجهاز {state === "denied" && "(مرفوضة من إعدادات المتصفح)"}
    </button>
  );
}

export function TzField({ defaultValue }: { defaultValue: string }) {
  const [tz, setTz] = useState(defaultValue);
  return (
    <div>
      <label className="label">المنطقة الزمنية (لحساب اليوم والأيام المتتالية)</label>
      <div className="flex gap-2">
        <input name="timezone" value={tz} onChange={(e) => setTz(e.target.value)} className="input" dir="ltr" />
        <button type="button" className="btn-ghost whitespace-nowrap" onClick={() => setTz(Intl.DateTimeFormat().resolvedOptions().timeZone)}>استخدم منطقة جهازي</button>
      </div>
    </div>
  );
}
