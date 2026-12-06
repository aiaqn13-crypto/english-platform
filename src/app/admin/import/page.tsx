import { ImportForm } from "./ImportForm";
export default function ImportPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <h1 className="text-2xl font-bold">استيراد مستخدمين من CSV</h1>
      <div className="card text-sm">
        <p>صف العناوين مطلوب. الأعمدة: <code dir="ltr">email,full_name,password,role,expires_at,phone</code></p>
        <p className="mt-1 text-slate-500">المطلوب فقط email و full_name. إن لم تُحدد كلمة مرور (8 أحرف على الأقل) تُولَّد واحدة وتظهر في النتائج. الحسابات المستوردة تكون نشطة مباشرة.</p>
        <pre dir="ltr" className="mt-2 rounded bg-slate-100 p-2 text-xs dark:bg-slate-800">{`email,full_name,password,role,expires_at,phone
ali@example.com,علي أحمد,Secret123!,user,2027-06-30,0500000000`}</pre>
      </div>
      <ImportForm />
    </div>
  );
}
