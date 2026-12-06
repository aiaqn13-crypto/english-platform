import "server-only";
import { getUserStrict, isStaff, type Role, type SessionUser } from "./session";
import { supabaseAdmin } from "./supabase-admin";

/** Strict (uncached) staff check for every admin mutation. */
export async function assertStaff(): Promise<SessionUser> {
  const u = await getUserStrict();
  if (!u || !isStaff(u.role)) throw new Error("forbidden");
  return u;
}
/** Owner can manage anyone except demoting themselves; admin can manage only plain users. */
export async function assertCanManage(actor: SessionUser, targetId: string, newRole?: Role) {
  const { data: t } = await supabaseAdmin().from("profiles").select("role").eq("id", targetId).single();
  if (!t) throw new Error("not_found");
  if (actor.role !== "owner") {
    if (t.role !== "user") throw new Error("forbidden");
    if (newRole && newRole !== "user") throw new Error("forbidden");
  }
  if (actor.id === targetId && newRole && newRole !== actor.role) throw new Error("cannot_change_own_role");
  return t.role as Role;
}
