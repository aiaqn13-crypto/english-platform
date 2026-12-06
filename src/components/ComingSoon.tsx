export function ComingSoon({ title, icon, desc }: { title: string; icon: string; desc: string }) {
  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="mb-6 text-2xl font-bold">{icon} {title}</h1>
      <div className="card text-center">
        <div className="mb-3 text-5xl">{icon}</div>
        <p className="text-slate-600 dark:text-slate-300">{desc}</p>
        <p className="mt-2 text-sm text-slate-400">هذا القسم قيد الإعداد وسيكون متاحاً قريباً.</p>
      </div>
    </div>
  );
}
