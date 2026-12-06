"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { assertCanManage, assertStaff } from "@/lib/admin-guard";
import { exerciseFromForm, parseExamples } from "@/lib/content-form";
import { LEVEL_CODES, type LevelCode } from "@/lib/exercise-types";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const num = (f: FormData, k: string, d = 0) => { const n = Number(str(f, k)); return Number.isFinite(n) ? Math.round(n) : d; };
const uuid = (s: string) => { if (!/^[0-9a-f-]{36}$/i.test(s)) throw new Error("invalid_id"); return s; };
const KINDS = ["grammar", "vocab", "reading", "listening", "writing", "speaking", "phonics", "test"];
const back = (path: string, err?: unknown) => redirect(err ? `${path}?error=${encodeURIComponent(err instanceof Error ? err.message : String(err))}` : path);
function check(error: { message: string } | null) { if (error) throw new Error(error.message); }

// ---------- units ----------
export async function saveUnitAction(fd: FormData) {
  await assertStaff();
  const id = str(fd, "id");
  const row = {
    title_ar: str(fd, "title_ar"), title_en: str(fd, "title_en") || null, description_ar: str(fd, "description_ar") || null,
    sort_order: num(fd, "sort_order"), published: fd.get("published") === "on",
  };
  if (!row.title_ar) back(id ? `/admin/content/units/${id}` : "/admin/content", "العنوان مطلوب");
  const db = supabaseAdmin();
  if (id) {
    const { error } = await db.from("units").update(row).eq("id", uuid(id)); check(error);
    revalidatePath(`/admin/content/units/${id}`); revalidatePath("/admin/content"); revalidatePath("/lessons");
    return;
  }
  const level = str(fd, "level") as LevelCode;
  if (!LEVEL_CODES.includes(level)) throw new Error("invalid_level");
  const { data: lv } = await db.from("levels").select("id").eq("code", level).single();
  const { data, error } = await db.from("units").insert({ ...row, level_id: lv!.id }).select("id").single(); check(error);
  revalidatePath("/admin/content");
  redirect(`/admin/content/units/${data!.id}`);
}
export async function deleteUnitAction(fd: FormData) {
  await assertStaff();
  await supabaseAdmin().from("units").delete().eq("id", uuid(str(fd, "id")));
  revalidatePath("/admin/content"); revalidatePath("/lessons");
  redirect("/admin/content");
}

// ---------- lessons ----------
export async function saveLessonAction(fd: FormData) {
  await assertStaff();
  const id = str(fd, "id");
  const kind = str(fd, "kind");
  const row = {
    title_ar: str(fd, "title_ar"), title_en: str(fd, "title_en") || null, summary_ar: str(fd, "summary_ar") || null,
    kind: KINDS.includes(kind) ? kind : "grammar", sort_order: num(fd, "sort_order"),
    est_minutes: Math.min(240, Math.max(1, num(fd, "est_minutes", 15))), published: fd.get("published") === "on",
    content: { explanation_ar: str(fd, "explanation_ar"), examples: parseExamples(str(fd, "examples")), tips_ar: str(fd, "tips_ar") },
  };
  const db = supabaseAdmin();
  if (id) {
    if (!row.title_ar) back(`/admin/content/lessons/${id}`, "العنوان مطلوب");
    const { error } = await db.from("lessons").update(row).eq("id", uuid(id)); check(error);
    revalidatePath(`/admin/content/lessons/${id}`); revalidatePath("/lessons");
    return;
  }
  const unitId = uuid(str(fd, "unit_id"));
  if (!row.title_ar) back(`/admin/content/units/${unitId}`, "العنوان مطلوب");
  const { data, error } = await db.from("lessons").insert({ ...row, unit_id: unitId }).select("id").single(); check(error);
  revalidatePath(`/admin/content/units/${unitId}`);
  redirect(`/admin/content/lessons/${data!.id}`);
}
export async function deleteLessonAction(fd: FormData) {
  await assertStaff();
  const unitId = uuid(str(fd, "unit_id"));
  await supabaseAdmin().from("lessons").delete().eq("id", uuid(str(fd, "id")));
  revalidatePath(`/admin/content/units/${unitId}`); revalidatePath("/lessons");
  redirect(`/admin/content/units/${unitId}`);
}

// ---------- exercises ----------
export async function saveExerciseAction(fd: FormData) {
  await assertStaff();
  const lessonId = uuid(str(fd, "lesson_id"));
  const id = str(fd, "id");
  let ex;
  try { ex = exerciseFromForm(fd); } catch (e) { back(`/admin/content/lessons/${lessonId}`, e); return; }
  const row = { ...ex, sort_order: num(fd, "sort_order"), points: Math.min(20, Math.max(0, num(fd, "points", 1))), explanation_ar: str(fd, "explanation_ar") || null };
  const db = supabaseAdmin();
  const { error } = id ? await db.from("exercises").update(row).eq("id", uuid(id)).eq("lesson_id", lessonId)
                       : await db.from("exercises").insert({ ...row, lesson_id: lessonId });
  check(error);
  revalidatePath(`/admin/content/lessons/${lessonId}`);
  redirect(`/admin/content/lessons/${lessonId}`);
}
export async function deleteExerciseAction(fd: FormData) {
  await assertStaff();
  const lessonId = uuid(str(fd, "lesson_id"));
  await supabaseAdmin().from("exercises").delete().eq("id", uuid(str(fd, "id"))).eq("lesson_id", lessonId);
  revalidatePath(`/admin/content/lessons/${lessonId}`);
}

// ---------- tests ----------
export async function saveQuestionAction(fd: FormData) {
  await assertStaff();
  const kind = str(fd, "kind") === "level" ? "level" : "placement";
  const level = str(fd, "level") as LevelCode;
  const path = `/admin/content/tests?kind=${kind}&level=${level}`;
  if (!LEVEL_CODES.includes(level)) throw new Error("invalid_level");
  let ex;
  try { ex = exerciseFromForm(fd); } catch (e) { redirect(`${path}&error=${encodeURIComponent((e as Error).message)}`); }
  const id = str(fd, "id");
  const row = { ...ex, kind, level, sort_order: num(fd, "sort_order"), published: fd.get("published") === "on" };
  const db = supabaseAdmin();
  const { error } = id ? await db.from("test_questions").update(row).eq("id", uuid(id)) : await db.from("test_questions").insert(row);
  check(error);
  revalidatePath("/admin/content/tests");
  redirect(path);
}
export async function deleteQuestionAction(fd: FormData) {
  await assertStaff();
  await supabaseAdmin().from("test_questions").delete().eq("id", uuid(str(fd, "id")));
  revalidatePath("/admin/content/tests");
}
export async function saveLevelTestAction(fd: FormData) {
  await assertStaff();
  const level = str(fd, "level") as LevelCode;
  if (!LEVEL_CODES.includes(level)) throw new Error("invalid_level");
  const { error } = await supabaseAdmin().from("level_tests").upsert({
    level, title_ar: str(fd, "title_ar") || `اختبار نهاية ${level}`, pass_score: Math.min(100, Math.max(1, num(fd, "pass_score", 70))),
    published: fd.get("published") === "on",
  }, { onConflict: "level" });
  check(error);
  revalidatePath("/admin/content/tests");
}

// ---------- learner level (manual override) ----------
export async function setUserLevelAction(fd: FormData) {
  const actor = await assertStaff();
  const userId = uuid(str(fd, "user_id"));
  await assertCanManage(actor, userId);
  const level = str(fd, "level") as LevelCode;
  if (!LEVEL_CODES.includes(level)) throw new Error("invalid_level");
  const db = supabaseAdmin();
  const idx = LEVEL_CODES.indexOf(level);
  const now = new Date().toISOString();
  await db.from("user_levels").delete().eq("user_id", userId).gt("level", level);
  await db.from("user_levels").upsert(LEVEL_CODES.slice(0, idx + 1).map((l, i) => ({ user_id: userId, level: l, source: "admin", ...(i < idx ? { passed_at: now } : {}) })),
    { onConflict: "user_id,level" });
  await db.from("profiles").update({ current_level: level }).eq("id", userId);
  revalidatePath(`/admin/users/${userId}`);
}
