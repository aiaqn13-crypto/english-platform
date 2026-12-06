"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { NAV_GROUPS, type NavGroup } from "./nav";

const STORE = "ep_nav_collapsed";

export function Sidebar({ name, isStaff }: { name: string; isStaff: boolean }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const groups: NavGroup[] = [...NAV_GROUPS, ...(isStaff ? [{ id: "admin", title: "الإدارة", items: [{ href: "/admin", label: "لوحة الإدارة", icon: "🛡️" }] }] : [])];
  const active = (href: string) => (href === "/" ? path === "/" : path === href || path.startsWith(href + "/"));

  useEffect(() => { try { setCollapsed(JSON.parse(localStorage.getItem(STORE) || "{}")); } catch { /* ignore */ } }, []);
  useEffect(() => { setOpen(false); }, [path]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow; document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = prev; };
  }, [open]);
  const toggle = (id: string) => setCollapsed((c) => {
    const n = { ...c, [id]: !c[id] }; try { localStorage.setItem(STORE, JSON.stringify(n)); } catch { /* ignore */ } return n;
  });

  return (
    <>
      <header className="sticky top-0 z-40 flex items-center justify-between border-b border-slate-200 bg-white/90 px-4 py-3 backdrop-blur dark:border-slate-800 dark:bg-slate-900/90 lg:hidden">
        <span className="font-bold text-brand-600">منصة الإنجليزية</span>
        <button className="btn-ghost h-10 w-10 !px-0" onClick={() => setOpen(!open)} aria-label="القائمة" aria-expanded={open} aria-controls="app-sidebar">
          <span className="relative block h-4 w-5" aria-hidden>
            <span className={`absolute right-0 top-0 h-0.5 w-5 rounded bg-current transition-transform duration-300 motion-reduce:transition-none ${open ? "translate-y-[7px] rotate-45" : ""}`} />
            <span className={`absolute right-0 top-[7px] h-0.5 w-5 rounded bg-current transition-opacity duration-200 motion-reduce:transition-none ${open ? "opacity-0" : ""}`} />
            <span className={`absolute right-0 top-[14px] h-0.5 w-5 rounded bg-current transition-transform duration-300 motion-reduce:transition-none ${open ? "-translate-y-[7px] -rotate-45" : ""}`} />
          </span>
        </button>
      </header>
      <div aria-hidden onClick={() => setOpen(false)}
        className={`fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-[2px] transition-opacity duration-300 motion-reduce:transition-none lg:hidden ${open ? "opacity-100" : "pointer-events-none opacity-0"}`} />
      <aside id="app-sidebar"
        className={`fixed inset-y-0 right-0 z-50 flex w-72 flex-col overflow-y-auto border-l border-slate-200 bg-white p-4 shadow-2xl transition-transform duration-300 ease-out motion-reduce:transition-none dark:border-slate-800 dark:bg-slate-900 lg:sticky lg:top-0 lg:h-screen lg:w-64 lg:translate-x-0 lg:shadow-none ${open ? "translate-x-0" : "translate-x-full"}`}>
        <div className="mb-5 flex items-center gap-3 px-2">
          <div className="grid h-10 w-10 place-items-center rounded-2xl bg-gradient-to-br from-brand-500 to-brand-700 text-lg text-white shadow">E</div>
          <div className="min-w-0">
            <div className="font-bold text-brand-600">منصة الإنجليزية</div>
            <div className="truncate text-xs text-slate-500">مرحباً، {name}</div>
          </div>
        </div>
        <nav className="flex-1 space-y-4" aria-label="القائمة الرئيسية">
          {groups.map((g) => {
            const isCollapsed = !!(g.collapsible && collapsed[g.id] && !g.items.some((i) => active(i.href)));
            return (
              <div key={g.id}>
                {g.title && (g.collapsible ? (
                  <button onClick={() => toggle(g.id)} aria-expanded={!isCollapsed}
                    className="mb-1 flex w-full items-center justify-between rounded-lg px-3 py-1 text-xs font-semibold uppercase tracking-wide text-slate-400 transition-colors hover:text-slate-600 dark:hover:text-slate-200">
                    {g.title}
                    <span className={`transition-transform duration-200 motion-reduce:transition-none ${isCollapsed ? "rotate-90" : ""}`} aria-hidden>▾</span>
                  </button>
                ) : <div className="mb-1 px-3 py-1 text-xs font-semibold text-slate-400">{g.title}</div>)}
                <div className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out motion-reduce:transition-none ${isCollapsed ? "grid-rows-[0fr] opacity-0" : "grid-rows-[1fr] opacity-100"}`}>
                  <ul className="space-y-0.5 overflow-hidden">
                    {g.items.map((i) => {
                      const on = active(i.href);
                      return (
                        <li key={i.href}>
                          <Link href={i.href} aria-current={on ? "page" : undefined} tabIndex={isCollapsed ? -1 : undefined}
                            className={`group relative flex items-center gap-3 rounded-xl px-3 py-2 text-sm transition-colors duration-200 ${on ? "bg-brand-50 font-semibold text-brand-700 dark:bg-brand-700/20 dark:text-brand-100" : "text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"}`}>
                            <span className={`absolute inset-y-1.5 right-0 w-1 rounded-full bg-brand-600 transition-all duration-300 motion-reduce:transition-none ${on ? "scale-y-100 opacity-100" : "scale-y-0 opacity-0"}`} aria-hidden />
                            <span className="text-base transition-transform duration-200 group-hover:scale-110 motion-reduce:transform-none">{i.icon}</span>
                            {i.label}
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              </div>
            );
          })}
        </nav>
        <form action="/api/auth/logout" method="post" className="mt-6 border-t border-slate-200 pt-4 dark:border-slate-800">
          <button className="w-full rounded-xl px-3 py-2 text-right text-sm text-red-600 transition-colors hover:bg-red-50 dark:hover:bg-red-950">🚪 تسجيل الخروج</button>
        </form>
      </aside>
    </>
  );
}
