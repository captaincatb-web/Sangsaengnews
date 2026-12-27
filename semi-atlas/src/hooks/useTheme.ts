import { useEffect, useState } from "react";

const dark = () => {
  const set = document.documentElement.dataset.theme;
  return set ? set === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
};
/** 본 사이트와 함께 쓰는 화면 모드. 바뀌면 차트·그래프를 다시 그린다. */
export function useTheme(): "dark" | "light" {
  const [mode, setMode] = useState(dark);
  useEffect(() => {
    const update = () => setMode(dark());
    const seen = new MutationObserver(update), media = matchMedia("(prefers-color-scheme: dark)");
    seen.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    media.addEventListener("change", update);
    return () => { seen.disconnect(); media.removeEventListener("change", update); };
  }, []);
  return mode ? "dark" : "light";
}
/** 본 사이트 색 토큰의 현재 값. 캔버스에 그리는 차트에서 쓴다. */
export const token = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(`--${name}`).trim();
