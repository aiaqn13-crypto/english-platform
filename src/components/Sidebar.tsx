"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { NAV } from "./nav";

export function Sidebar({ name, isStaff }: { name: string; isStaff: boolean }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const items = [...NAV, ...(isStaff ? [{ href: "/admin", label: "لوحة الإدارة", icon: "🛡️" }] : [])];
  const active = (href: string) => (href === "/" ? path === "/" : path.startsWith(href));
  return (
    <>
      <header className="sticky top-0 z-40 flex items-center justify-between border-b border-slate-200 bg-white/90 px-4 py-3 backdrop-blur dark:border-slate-800 dark:bg-slate-900/90 lg:hidden">
        <span className="font-bold text-brand-600">منصة الإنجليزية</span>
        <button className="btn-ghost" onClick={() => setOpen(!open)} aria-label="القائمة">☰</button>
      </header>
      {open && <div className="fixed inset-0 z-40 bg-black/40 lg:hidden" onClick={() => setOpen(false)} />}
      <aside className={`fixed inset-y-0 right-0 z-50 w-64 transform border-l border-slate-200 bg-white p-4 transition-transform dark:border-slate-800 dark:bg-slate-900 lg:static lg:translate-x-0 ${open ? "translate-x-0" : "translate-x-full"}`}>
        <div className="mb-6 px-2">
          <div className="text-lg font-bold text-brand-600">منصة الإنجليزية</div>
          <div className="mt-1 truncate text-sm text-slate-500">مرحباً، {name}</div>
        </div>
        <nav className="space-y-1">
          {items.map((i) => (
            <Link key={i.href} href={i.href} onClick={() => setOpen(false)}
              className={`flex items-center gap-3 rounded-xl px-3 py-2 text-sm ${active(i.href) ? "bg-brand-50 font-semibold text-brand-700 dark:bg-brand-700/20 dark:text-brand-100" : "hover:bg-slate-100 dark:hover:bg-slate-800"}`}>
              <span>{i.icon}</span>{i.label}
            </Link>
          ))}
        </nav>
        <form action="/api/auth/logout" method="post" className="mt-6 px-2">
          <button className="w-full rounded-xl px-3 py-2 text-right text-sm text-red-600 hover:bg-red-50 dark:hover:bg-red-950">🚪 تسجيل الخروج</button>
        </form>
      </aside>
    </>
  );
}
