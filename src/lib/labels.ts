export const STATUS_LABEL: Record<string, string> = { pending: "بانتظار الموافقة", active: "نشط", suspended: "موقوف", expired: "منتهي" };
export const STATUS_COLOR: Record<string, string> = {
  pending: "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200",
  active: "bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-200",
  suspended: "bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-200",
  expired: "bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
};
export const ROLE_LABEL: Record<string, string> = { owner: "مالك", admin: "مشرف", user: "مستخدم" };
export const ALERT_LABEL: Record<string, string> = {
  many_ips: "عناوين IP كثيرة", many_devices: "أجهزة كثيرة", device_limit: "تجاوز حد الأجهزة", brute_force: "محاولات دخول متكررة",
};
export const fmt = (d?: string | null) => (d ? new Date(d).toLocaleString("ar", { dateStyle: "medium", timeStyle: "short" }) : "—");
