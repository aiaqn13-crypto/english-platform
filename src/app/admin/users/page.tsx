import Link from "next/link";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { fmt, ROLE_LABEL, STATUS_COLOR, STATUS_LABEL } from "@/lib/labels";
import { setStatusAction } from "../actions";

const PAGE = 25;
export default async function UsersPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const q = (sp.q ?? "").trim(); const status = sp.status ?? ""; const role = sp.role ?? ""; const level = sp.level ?? "";
  const page = Math.max(1, Number(sp.page ?? 1));
  let query = supabaseAdmin().from("profiles")
    .select("id, email, full_name, role, status, expires_at, current_level, last_login_at, created_at", { count: "exact" })
    .order("created_at", { ascending: false }).range((page - 1) * PAGE, page * PAGE - 1);
  if (q) { const s = q.replace(/[%,()]/g, ""); query = query.or(`full_name.ilike.%${s}%,email.ilike.%${s}%,phone.ilike.%${s}%`); }
  if (status) query = query.eq("status", status);
  if (role) query = query.eq("role", role);
  if (level) query = query.eq("current_level", level);
  const { data: users, count } = await query;
  const pages = Math.max(1, Math.ceil((count ?? 0) / PAGE));
  const qs = (p: number) => new URLSearchParams({ q, status, role, level, page: String(p) }).toString();

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between"><h1 className="text-2xl font-bold">المستخدمون ({count ?? 0})</h1>
        <Link href="/admin/users/new" className="btn-primary">➕ مستخدم جديد</Link></div>
      <form className="card grid gap-2 md:grid-cols-5">
        <input name="q" defaultValue={q} placeholder="بحث بالاسم أو البريد أو الجوال" className="input md:col-span-2" />
        <select name="status" defaultValue={status} className="input"><option value="">كل الحالات</option>
          {Object.entries(STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        <select name="role" defaultValue={role} className="input"><option value="">كل الصلاحيات</option>
          {Object.entries(ROLE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        <div className="flex gap-2">
          <select name="level" defaultValue={level} className="input"><option value="">كل المستويات</option>
            {["A0", "A1", "A2", "B1", "B2", "C1"].map((l) => <option key={l}>{l}</option>)}</select>
          <button className="btn-primary">بحث</button>
        </div>
      </form>
      <div className="card overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead className="bg-slate-100 text-right dark:bg-slate-800"><tr>
            <th className="p-3">الاسم</th><th className="p-3">البريد</th><th className="p-3">الصلاحية</th><th className="p-3">الحالة</th>
            <th className="p-3">المستوى</th><th className="p-3">ينتهي</th><th className="p-3">آخر دخول</th><th className="p-3">إجراءات</th></tr></thead>
          <tbody>
            {(users ?? []).map((u) => (
              <tr key={u.id} className="border-t border-slate-100 dark:border-slate-800">
                <td className="p-3"><Link href={`/admin/users/${u.id}`} className="font-medium text-brand-600 hover:underline">{u.full_name || "—"}</Link></td>
                <td className="p-3" dir="ltr">{u.email}</td>
                <td className="p-3">{ROLE_LABEL[u.role]}</td>
                <td className="p-3"><span className={`badge ${STATUS_COLOR[u.status]}`}>{STATUS_LABEL[u.status]}</span></td>
                <td className="p-3">{u.current_level ?? "—"}</td>
                <td className="p-3">{u.expires_at ? fmt(u.expires_at) : "—"}</td>
                <td className="p-3">{fmt(u.last_login_at)}</td>
                <td className="p-3">
                  <form action={setStatusAction} className="flex gap-1">
                    <input type="hidden" name="id" value={u.id} />
                    {u.status !== "active" && <button name="status" value="active" className="btn-ghost px-2 py-1 text-xs">تفعيل</button>}
                    {u.status !== "suspended" && <button name="status" value="suspended" className="btn-ghost px-2 py-1 text-xs text-red-600">إيقاف</button>}
                  </form>
                </td>
              </tr>
            ))}
            {(users ?? []).length === 0 && <tr><td colSpan={8} className="p-6 text-center text-slate-500">لا توجد نتائج</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="flex items-center justify-center gap-2 text-sm">
        {page > 1 && <Link className="btn-ghost" href={`?${qs(page - 1)}`}>السابق</Link>}
        <span>صفحة {page} من {pages}</span>
        {page < pages && <Link className="btn-ghost" href={`?${qs(page + 1)}`}>التالي</Link>}
      </div>
    </div>
  );
}
