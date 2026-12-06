import { getUserStrict } from "@/lib/session";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { bad, ok, unauthorized } from "@/lib/user-guard";

export const runtime = "nodejs";
const UUID = /^[0-9a-f-]{36}$/i;
// POST { word_id, add: boolean } — add/remove a word from "my words".
export async function POST(req: Request) {
  const user = await getUserStrict();
  if (!user) return unauthorized();
  const b = (await req.json().catch(() => ({}))) as { word_id?: string; add?: boolean };
  if (!b.word_id || !UUID.test(b.word_id)) return bad("invalid");
  const db = supabaseAdmin();
  if (b.add === false) {
    await db.from("user_words").delete().eq("user_id", user.id).eq("word_id", b.word_id);
    return ok({ saved: false });
  }
  const { data: w } = await db.from("words").select("id").eq("id", b.word_id).maybeSingle();
  if (!w) return bad("not_found", 404);
  const { count } = await db.from("user_words").select("word_id", { count: "exact", head: true }).eq("user_id", user.id);
  if ((count ?? 0) >= 5000) return bad("limit", 409);
  const { error } = await db.from("user_words").upsert({ user_id: user.id, word_id: b.word_id }, { onConflict: "user_id,word_id", ignoreDuplicates: true });
  if (error) return bad("db_error", 500);
  return ok({ saved: true });
}
