/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        navy: { 900: "#0b1f3a", 800: "#12294a", 700: "#1b375f" },
        eq: "#2563eb", pt: "#0f766e", mt: "#15803d", rm: "#b45309", co: "#475569", risk: "#b91c1c", warn: "#c2410c", unk: "#6b7280",
      },
      fontFamily: { sans: ["Pretendard", "Noto Sans KR", "system-ui", "sans-serif"] },
    },
  },
  plugins: [],
};
