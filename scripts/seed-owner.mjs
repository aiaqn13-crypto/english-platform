// Usage: node --env-file=.env.local scripts/seed-owner.mjs   (or: npm run seed:owner)
import { createClient } from "@supabase/supabase-js";
import { readFileSync, existsSync } from "node:fs";

if (existsSync(".env.local")) {
  for (const line of readFileSync(".env.local", "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}
const { NEXT_PUBLIC_SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: key, OWNER_EMAIL: email, OWNER_PASSWORD: password, OWNER_NAME: name = "المالك" } = process.env;
if (!url || !key || !email || !password) {
  console.error("Missing env: NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, OWNER_EMAIL, OWNER_PASSWORD");
  process.exit(1);
}
const db = createClient(url, key, { auth: { persistSession: false } });

let userId;
const { data, error } = await db.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: name } });
if (error) {
  // already exists → find it and reset password
  let page = 1;
  while (!userId) {
    const { data: list, error: e2 } = await db.auth.admin.listUsers({ page, perPage: 1000 });
    if (e2) { console.error(e2.message); process.exit(1); }
    const u = list.users.find((x) => x.email?.toLowerCase() === email.toLowerCase());
    if (u) userId = u.id;
    if (list.users.length < 1000) break;
    page++;
  }
  if (!userId) { console.error(error.message); process.exit(1); }
  await db.auth.admin.updateUserById(userId, { password });
} else userId = data.user.id;

const { error: pErr } = await db.from("profiles").upsert({ id: userId, email: email.toLowerCase(), full_name: name, role: "owner", status: "active", max_devices: 5 });
if (pErr) { console.error("Profile error (did you run the migration?):", pErr.message); process.exit(1); }
console.log(`✓ Owner ready: ${email} (${userId})`);
