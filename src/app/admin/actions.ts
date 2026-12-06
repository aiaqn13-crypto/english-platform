"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { revokeAllSessions, type Role } from "@/lib/session";
import { assertCanManage, assertStaff } from "@/lib/admin-guard";

type Status = "pending" | "active" | "suspended" | "expired";
const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

export async function createUserAction(fd: FormData) {
  const actor = await assertStaff();
  const email = str(fd, "email").toLowerCase();
  const password = str(fd, "password");
  const full_name = str(fd, "full_name");
  const role = (str(fd, "role") || "user") as Role;
  if (actor.role !== "owner" && role !== "user") throw new Error("forbidden");
  const expires = str(fd, "expires_at");
  const db = supabaseAdmin();
  const { data, error } = await db.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name } });
  if (error || !data.user) redirect(`/admin/users/new?error=${encodeURIComponent(error?.message ?? "error")}`);
  await db.from("profiles").upsert({
    id: data.user.id, email, full_name, role, status: "active",
    expires_at: expires ? new Date(expires).toISOString() : null,
    approved_by: actor.id, approved_at: new Date().toISOString(),
  });
  revalidatePath("/admin/users");
  redirect(`/admin/users/${data.user.id}`);
}

export async function updateUserAction(fd: FormData) {
  const actor = await assertStaff();
  const id = str(fd, "id");
  const role = (str(fd, "role") || undefined) as Role | undefined;
  await assertCanManage(actor, id, role);
  const status = str(fd, "status") as Status;
  const expires = str(fd, "expires_at");
  const maxDevices = Number(str(fd, "max_devices") || 2);
  const patch: Record<string, unknown> = {
    full_name: str(fd, "full_name"), phone: str(fd, "phone") || null,
    expires_at: expires ? new Date(expires).toISOString() : null,
    max_devices: Math.min(5, Math.max(1, maxDevices)),
  };
  if (status) patch.status = status;
  if (role) patch.role = role;
  const db = supabaseAdmin();
  const { data: before } = await db.from("profiles").select("status").eq("id", id).single();
  if (status === "active" && before?.status === "pending") { patch.approved_by = actor.id; patch.approved_at = new Date().toISOString(); }
  await db.from("profiles").update(patch).eq("id", id);
  if (status && status !== "active") await revokeAllSessions(id, `status_${status}`);
  const pw = str(fd, "new_password");
  if (pw.length >= 8) { await db.auth.admin.updateUserById(id, { password: pw }); await revokeAllSessions(id, "password_reset"); }
  revalidatePath(`/admin/users/${id}`); revalidatePath("/admin/users");
}

export async function setStatusAction(fd: FormData) {
  const actor = await assertStaff();
  const id = str(fd, "id"); const status = str(fd, "status") as Status;
  await assertCanManage(actor, id);
  const patch: Record<string, unknown> = { status };
  if (status === "active") { patch.approved_by = actor.id; patch.approved_at = new Date().toISOString(); }
  await supabaseAdmin().from("profiles").update(patch).eq("id", id);
  if (status !== "active") await revokeAllSessions(id, `status_${status}`);
  revalidatePath("/admin/users"); revalidatePath(`/admin/users/${id}`); revalidatePath("/admin");
}

export async function revokeSessionsAction(fd: FormData) {
  const actor = await assertStaff();
  const id = str(fd, "id"); await assertCanManage(actor, id);
  await revokeAllSessions(id, "admin_revoke");
  revalidatePath(`/admin/users/${id}`);
}

export async function resetDevicesAction(fd: FormData) {
  const actor = await assertStaff();
  const id = str(fd, "id"); await assertCanManage(actor, id);
  await supabaseAdmin().from("devices").delete().eq("user_id", id);
  await revokeAllSessions(id, "devices_reset");
  revalidatePath(`/admin/users/${id}`);
}

export async function deleteUserAction(fd: FormData) {
  const actor = await assertStaff();
  const id = str(fd, "id"); await assertCanManage(actor, id);
  if (id === actor.id) throw new Error("cannot_delete_self");
  await supabaseAdmin().auth.admin.deleteUser(id); // cascades to profile & related rows
  revalidatePath("/admin/users");
  redirect("/admin/users");
}

export async function resolveAlertAction(fd: FormData) {
  const actor = await assertStaff();
  await supabaseAdmin().from("security_alerts").update({ resolved: true, resolved_by: actor.id }).eq("id", Number(str(fd, "id")));
  revalidatePath("/admin/alerts"); revalidatePath("/admin");
}
