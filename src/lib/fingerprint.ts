"use client";
/** Stable-ish device fingerprint: a random id persisted in localStorage combined with hardware/browser traits. */
export async function getFingerprint(): Promise<string> {
  let id = localStorage.getItem("ep_device_id");
  if (!id) { id = crypto.randomUUID(); localStorage.setItem("ep_device_id", id); }
  const traits = [
    navigator.userAgent, navigator.language, navigator.hardwareConcurrency,
    screen.width + "x" + screen.height, screen.colorDepth, Intl.DateTimeFormat().resolvedOptions().timeZone,
    (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? "", canvasHash(),
  ].join("|");
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(id + "::" + traits));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}
function canvasHash() {
  try {
    const c = document.createElement("canvas"); c.width = 200; c.height = 40;
    const x = c.getContext("2d"); if (!x) return "";
    x.textBaseline = "top"; x.font = "16px Arial"; x.fillStyle = "#f60"; x.fillRect(0, 0, 100, 20);
    x.fillStyle = "#069"; x.fillText("EnglishPlatform✓", 2, 2);
    return c.toDataURL().slice(-64);
  } catch { return ""; }
}
export function deviceLabel() {
  const ua = navigator.userAgent;
  const os = /Android/.test(ua) ? "Android" : /iPhone|iPad/.test(ua) ? "iOS" : /Windows/.test(ua) ? "Windows" : /Mac/.test(ua) ? "macOS" : /Linux/.test(ua) ? "Linux" : "Device";
  const br = /Edg\//.test(ua) ? "Edge" : /Chrome\//.test(ua) ? "Chrome" : /Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "Browser";
  return `${br} - ${os}`;
}
