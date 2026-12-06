import { requireStaff } from "@/lib/session";
import { createUserAction } from "../../actions";

export default async function NewUser({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const me = await requireStaff();
  const { error } = await searchParams;
  return (
    <form action={createUserAction} className="card mx-auto max-w-lg space-y-3">
      <h1 className="text-xl font-bold">إضافة مستخدم</h1>
      {error && <div className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</div>}
      <div><label className="label">الاسم الكامل</label><input name="full_name" required className="input" /></div>
      <div><label className="label">البريد الإلكتروني</label><input name="email" type="email" required className="input" dir="ltr" /></div>
      <div><label className="label">كلمة المرور</label><input name="password" type="text" minLength={8} required className="input" dir="ltr" /></div>
      <div><label className="label">الصلاحية</label><select name="role" className="input" defaultValue="user">
        <option value="user">مستخدم</option>{me.role === "owner" && <><option value="admin">مشرف</option><option value="owner">مالك</option></>}</select></div>
      <div><label className="label">تاريخ الانتهاء (اختياري)</label><input name="expires_at" type="datetime-local" className="input" /></div>
      <button className="btn-primary w-full">إنشاء الحساب</button>
    </form>
  );
}
