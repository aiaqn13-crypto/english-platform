"use client";
/**
 * Pluggable pronunciation: 1) stored audio (private Storage path → short-lived signed URL from
 * /api/audio/sign, session-checked), 2) fallback: browser Web Speech API with an en-GB / en-US voice.
 */
export type Accent = "uk" | "us";
let current: HTMLAudioElement | null = null;

function pickVoice(lang: string): SpeechSynthesisVoice | undefined {
  const vs = window.speechSynthesis.getVoices();
  const exact = vs.filter((v) => v.lang.replace("_", "-").toLowerCase() === lang.toLowerCase());
  return exact.find((v) => /natural|neural|google|premium|enhanced/i.test(v.name)) ?? exact[0]
    ?? vs.find((v) => v.lang.toLowerCase().startsWith("en"));
}
export function speakTts(text: string, accent: Accent, rate = 0.9): Promise<boolean> {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return Promise.resolve(false);
  return new Promise((resolve) => {
    const run = () => {
      const lang = accent === "uk" ? "en-GB" : "en-US";
      const u = new SpeechSynthesisUtterance(text);
      u.lang = lang; u.rate = rate; const v = pickVoice(lang); if (v) u.voice = v;
      u.onend = () => resolve(true); u.onerror = () => resolve(false);
      window.speechSynthesis.cancel(); window.speechSynthesis.speak(u);
    };
    if (window.speechSynthesis.getVoices().length) run();
    else { window.speechSynthesis.onvoiceschanged = () => { window.speechSynthesis.onvoiceschanged = null; run(); }; setTimeout(run, 400); }
  });
}
export async function playPronunciation(text: string, accent: Accent, audioPath?: string | null): Promise<void> {
  current?.pause();
  if (audioPath) {
    try {
      const r = await fetch(`/api/audio/sign?path=${encodeURIComponent(audioPath)}`, { cache: "no-store" });
      if (r.ok) {
        const { url } = (await r.json()) as { url: string };
        current = new Audio(url);
        await current.play();
        return;
      }
    } catch { /* fall through to TTS */ }
  }
  await speakTts(text, accent);
}
