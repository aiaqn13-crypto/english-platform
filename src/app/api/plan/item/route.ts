import { getUserStrict } from "@/lib/session";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { getPlan, localDate, recordActivity } from "@/lib/learning";
import { bad, ok, unauthorized } from "@/lib/user-guard";

export const runtime = "nodejs";
// POST { id, done } — tick a daily plan item. Minutes/points are counted once per item.
export async function POST(req: Request) {
  const user = await getUserStrict();
  if (!user) return unauthorized();
  const b = (await req.json().catch(() => ({}))) as { id?: string; done?: boolean };
  if (!b.id) return bad("invalid");
  const db = supabaseAdmin();
  const plan = await getPlan(user.id);
  const { data: item } = await db.from("daily_plan_items").select("id, kind, minutes, plan_date, done_at")
    .eq("id", b.id).eq("user_id", user.id).maybeSingle();
  if (!item) return bad("not_found", 404);
  if (item.plan_date !== localDate(plan.timezone)) return bad("not_today", 409);
  await db.from("daily_plan_items").update({ done_at: b.done ? new Date().toISOString() : null }).eq("id", item.id);
  if (!b.done) return ok({ done: false });
  // Dedupe through point_events: minutes are only added the first time the item is completed.
  const { data: seen } = await db.from("point_events").select("id").eq("user_id", user.id).eq("reason", `plan:${item.kind}`).eq("ref", item.id).maybeSingle();
  const r = await recordActivity(user.id, plan.timezone, {
    points: 5, reason: `plan:${item.kind}`, ref: item.id, minutes: seen ? 0 : item.minutes, hours: plan.daily_hours,
  });
  return ok({ done: true, awarded: r.awarded, goal_achieved: r.goal_achieved, new_badges: r.new_badges });
}
