import type { Config } from "tailwindcss";
export default {
  darkMode: "class",
  content: ["./src/**/*.{ts,tsx}"],
  theme: { extend: {
    colors: { brand: { 50: "#eef6ff", 100: "#d9eaff", 500: "#2f7cf6", 600: "#1d63db", 700: "#174fb0" } },
    fontFamily: { sans: ["Tajawal", "Segoe UI", "Tahoma", "sans-serif"] },
    keyframes: {
      "page-in": { from: { opacity: "0", transform: "translateY(8px)" }, to: { opacity: "1", transform: "none" } },
      "fade-up": { from: { opacity: "0", transform: "translateY(10px)" }, to: { opacity: "1", transform: "none" } },
      "pop": { "0%": { transform: "scale(.95)", opacity: "0" }, "100%": { transform: "scale(1)", opacity: "1" } },
    },
    animation: {
      "page-in": "page-in .35s cubic-bezier(.2,.7,.2,1) both",
      "fade-up": "fade-up .4s cubic-bezier(.2,.7,.2,1)",
      "pop": "pop .2s ease-out both",
    },
  } },
  plugins: [],
} satisfies Config;
