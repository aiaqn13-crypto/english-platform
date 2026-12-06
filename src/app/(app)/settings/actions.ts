"use server";
import { revalidatePath } from "next/cache";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { assertUser } from "@/lib/user-guard";
import { getPlan, isValidTz, rebuildTodayPlan } from "@/lib/learning";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

export async function saveStudyPlanAction(fd: FormData) {
  const user = await assertUser();
  const hours = Number(str(fd, "daily_hours"));
  if (![1, 2, 3].includes(hours)) throw new Error("invalid");
  const tz = str(fd, "timezone");
  const time = str(fd, "reminder_time");
  const before = await getPlan(user.id);
  const plan = {
    daily_hours: hours,
    timezone: tz && isValidTz(tz) ? tz : before.timezone,
    reminder_enabled: fd.get("reminder_enabled") === "on",
    reminder_time: /^\d{2}:\d{2}$/.test(time) ? time : before.reminder_time,
  };
  const db = supabaseAdmin();
  await db.from("study_plans").upsert({ user_id: user.id, ...plan }, { onConflict: "user_id" });
  await db.from("profiles").update({ daily_hours: hours }).eq("id", user.id);
  if (before.daily_hours !== hours || before.timezone !== plan.timezone) await rebuildTodayPlan(user.id, plan);
  revalidatePath("/settings"); revalidatePath("/today"); revalidatePath("/", "layout");
}
