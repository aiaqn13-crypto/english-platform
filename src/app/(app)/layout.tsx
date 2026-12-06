import { Sidebar } from "@/components/Sidebar";
import { Watermark } from "@/components/Watermark";
import { isStaff, requireUser } from "@/lib/session";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { getPlan, localDate } from "@/lib/learning";
import { ReminderClient } from "@/components/learn/ReminderClient";

export const dynamic = "force-dynamic";
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const plan = await getPlan(user.id);
  const date = localDate(plan.timezone);
  const { data: goal } = plan.reminder_enabled
    ? await supabaseAdmin().from("daily_goals").select("achieved_at").eq("user_id", user.id).eq("goal_date", date).maybeSingle()
    : { data: null };
  return (
    <div className="min-h-screen lg:flex">
      <Sidebar name={user.name} isStaff={isStaff(user.role)} />
      <main className="min-w-0 flex-1 p-4 lg:p-8">{children}</main>
      <ReminderClient enabled={plan.reminder_enabled} time={plan.reminder_time.slice(0, 5)} achieved={!!goal?.achieved_at} date={date} />
      <Watermark name={user.name} id={user.id} fullscreen />
    </div>
  );
}
