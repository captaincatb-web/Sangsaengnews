import colors from "tailwindcss/colors";
import plugin from "tailwindcss/plugin";

// 색은 본 사이트(site/theme.page.css)의 토큰을 그대로 쓴다. 밝은·어두운 화면은 토큰이 바뀌면 함께 바뀐다.
const token = (name) => `color-mix(in srgb, var(--${name}) calc(<alpha-value> * 100%), transparent)`;
const scale = (map) => Object.fromEntries(Object.entries(map).map(([k, v]) => [k, token(v)]));
// 상태 표시 색(확인·보도·후보 등)은 어두운 화면에서 밝기 순서를 뒤집는다
const STATUS = ["teal", "amber", "red", "indigo", "fuchsia", "yellow", "orange", "gray"];
const STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950];
const statusVars = (dark) => Object.fromEntries(STATUS.flatMap((c) => STEPS.map((s, i) => [`--st-${c}-${s}`, colors[c][dark ? STEPS[STEPS.length - 1 - i] : s]])));

/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        surface: token("surface"), brand: { DEFAULT: token("brand"), ink: token("brand-ink"), soft: token("brand-soft"), hover: token("primary-hover") },
        slate: scale({ 50: "subtle", 100: "subtle", 200: "line", 300: "line-2", 400: "text-3", 500: "text-3", 600: "text-2", 700: "text-2", 800: "text", 900: "text-strong" }),
        blue: scale({ 50: "primary-5", 100: "primary-10", 200: "primary-20", 400: "primary-hover", 500: "primary", 600: "primary", 700: "primary-text", 800: "primary-text", 900: "primary-text" }),
        ...Object.fromEntries(STATUS.map((c) => [c, Object.fromEntries(STEPS.map((s) => [s, token(`st-${c}-${s}`)]))])),
      },
      fontFamily: { sans: ['"Pretendard GOV"', "Pretendard", "Noto Sans KR", "system-ui", "sans-serif"] },
    },
  },
  plugins: [plugin(({ addBase }) => addBase({
    ":root": statusVars(false),
    ':root[data-theme="dark"]': statusVars(true),
    "@media (prefers-color-scheme: dark)": { ':root:not([data-theme="light"])': statusVars(true) },
  }))],
};
