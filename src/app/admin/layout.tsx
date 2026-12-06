import Link from "next/link";
import { requireStaff } from "@/lib/session";
import { ThemeToggle } from "@/components/ThemeToggle";

export const dynamic = "force-dynamic";
const LINKS = [
  { href: "/admin", label: "📊 الإحصائيات" },
  { href: "/admin/users", label: "👥 المستخدمون" },
  { href: "/admin/users/new", label: "➕ مستخدم جديد" },
  { href: "/admin/import", label: "📥 استيراد CSV" },
  { href: "/admin/content", label: "📚 المحتوى" },
  { href: "/admin/alerts", label: "🚨 التنبيهات الأمنية" },
  { href: "/", label: "↩️ العودة للمنصة" },
];
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const u = await requireStaff();
  return (
    <div className="min-h-screen">
      <header className="border-b border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-2 px-4 py-3">
          <span className="ml-4 font-bold text-brand-600">🛡️ لوحة الإدارة</span>
          {LINKS.map((l) => <Link key={l.href} href={l.href} className="rounded-lg px-3 py-1.5 text-sm hover:bg-slate-100 dark:hover:bg-slate-800">{l.label}</Link>)}
          <span className="mr-auto text-sm text-slate-500">{u.name} ({u.role === "owner" ? "مالك" : "مشرف"})</span>
          <ThemeToggle />
        </div>
      </header>
      <main className="mx-auto max-w-7xl p-4">{children}</main>
    </div>
  );
}
