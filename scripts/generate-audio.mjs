// Generates word / example pronunciations with OpenAI TTS, uploads them to the PRIVATE Supabase
// Storage bucket (default "audio") and stores the object path in public.words (audio_uk / audio_us /
// example_audio). The app serves them only via short-lived signed URLs after a session check.
//
// Usage:
//   OPENAI_API_KEY=sk-... node scripts/generate-audio.mjs [--level A1] [--limit 100] [--only word|example] [--force] [--concurrency 4]
//   npm run audio:generate -- --level A1
// Env (read from .env.local too): NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, OPENAI_API_KEY,
//   AUDIO_BUCKET (default audio), TTS_MODEL (default gpt-4o-mini-tts), TTS_VOICE_UK (default fable), TTS_VOICE_US (default alloy)
// Idempotent: rows that already have a path are skipped unless --force.
import { createClient } from "@supabase/supabase-js";
import { readFileSync, existsSync } from "node:fs";

if (existsSync(".env.local")) {
  for (const line of readFileSync(".env.local", "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}
const args = process.argv.slice(2);
const arg = (n, d) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : d; };
const flag = (n) => args.includes(`--${n}`);
const LEVEL = arg("level"); const LIMIT = Number(arg("limit", "100000")); const ONLY = arg("only"); const FORCE = flag("force");
const CONC = Math.max(1, Math.min(10, Number(arg("concurrency", "4"))));
const { NEXT_PUBLIC_SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: key, OPENAI_API_KEY: openai } = process.env;
const BUCKET = process.env.AUDIO_BUCKET || "audio";
const MODEL = process.env.TTS_MODEL || "gpt-4o-mini-tts";
const VOICE = { uk: process.env.TTS_VOICE_UK || "fable", us: process.env.TTS_VOICE_US || "alloy" };
const INSTR = { uk: "Speak clearly with a standard British (RP) accent, at a calm pace for language learners.",
  us: "Speak clearly with a standard General American accent, at a calm pace for language learners." };
if (!url || !key || !openai) { console.error("Missing env: NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, OPENAI_API_KEY"); process.exit(1); }
const db = createClient(url, key, { auth: { persistSession: false } });

const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "x";
async function tts(text, accent) {
  for (let attempt = 1; ; attempt++) {
    const body = { model: MODEL, voice: VOICE[accent], input: text, response_format: "mp3" };
    if (MODEL.includes("gpt-4o")) body.instructions = INSTR[accent];
    const r = await fetch("https://api.openai.com/v1/audio/speech", {
      method: "POST", headers: { Authorization: `Bearer ${openai}`, "Content-Type": "application/json" }, body: JSON.stringify(body),
    });
    if (r.ok) return Buffer.from(await r.arrayBuffer());
    if ((r.status === 429 || r.status >= 500) && attempt < 6) { await new Promise((s) => setTimeout(s, 1000 * 2 ** attempt)); continue; }
    throw new Error(`TTS ${r.status}: ${await r.text()}`);
  }
}
async function upload(path, buf) {
  const { error } = await db.storage.from(BUCKET).upload(path, buf, { contentType: "audio/mpeg", upsert: true, cacheControl: "31536000" });
  if (error) throw error;
}

let q = db.from("words").select("id, word, pos, example_en, audio_uk, audio_us, example_audio").order("rank").limit(LIMIT);
if (LEVEL) q = q.eq("level", LEVEL);
const rows = [];
for (let from = 0; ; from += 1000) {
  const { data, error } = await q.range(from, from + 999);
  if (error) { console.error(error.message); process.exit(1); }
  rows.push(...data); if (data.length < 1000 || rows.length >= LIMIT) break;
}
console.log(`${rows.length} words to check (model ${MODEL}, bucket ${BUCKET})`);
let done = 0, made = 0, failed = 0;
async function work(w) {
  const base = `words/${slug(w.word)}-${slug(w.pos || "x")}-${w.id.slice(0, 8)}`;
  const patch = {};
  try {
    if (ONLY !== "example") for (const a of ["uk", "us"]) {
      const col = `audio_${a}`;
      if (w[col] && !FORCE) continue;
      const path = `${base}/${a}.mp3`; await upload(path, await tts(w.word, a)); patch[col] = path; made++;
    }
    if (ONLY !== "word" && w.example_en && (!w.example_audio || FORCE)) {
      const path = `${base}/example-uk.mp3`; await upload(path, await tts(w.example_en, "uk")); patch.example_audio = path; made++;
    }
    if (Object.keys(patch).length) { const { error } = await db.from("words").update(patch).eq("id", w.id); if (error) throw error; }
  } catch (e) { failed++; console.error(`✗ ${w.word}: ${e.message}`); }
  if (++done % 25 === 0) console.log(`${done}/${rows.length} · files ${made} · failed ${failed}`);
}
let i = 0;
await Promise.all(Array.from({ length: CONC }, async () => { while (i < rows.length) await work(rows[i++]); }));
console.log(`done: ${done} words, ${made} files generated, ${failed} failed`);
