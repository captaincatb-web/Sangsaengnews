import { useEffect, useRef } from "react";
import * as echarts from "echarts";
import { token, useTheme } from "../hooks/useTheme";

function siteTheme() {
  const text = token("text-2"), line = token("line"), axis = { axisLabel: { color: text }, nameTextStyle: { color: text }, axisLine: { lineStyle: { color: token("line-2") } }, axisTick: { lineStyle: { color: token("line-2") } }, splitLine: { lineStyle: { color: line } } };
  return {
    textStyle: { fontFamily: '"Pretendard GOV", Pretendard, sans-serif', color: text }, title: { textStyle: { color: token("text-strong") } }, legend: { textStyle: { color: text } }, visualMap: { textStyle: { color: text } },
    tooltip: { backgroundColor: token("surface"), borderColor: token("line-2"), textStyle: { color: token("text") } }, bar: { label: { color: text } }, categoryAxis: axis, valueAxis: axis,
  };
}

export function Chart({ option, height = 280, label, onClick }: { option: echarts.EChartsOption; height?: number; label: string; onClick?: (p: any) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const inst = useRef<echarts.ECharts | null>(null);
  const theme = useTheme();
  useEffect(() => {
    inst.current = echarts.init(ref.current!, siteTheme(), { renderer: "canvas" });
    const ro = new ResizeObserver(() => inst.current?.resize());
    ro.observe(ref.current!);
    return () => { ro.disconnect(); inst.current?.dispose(); };
  }, [theme]);
  useEffect(() => {
    inst.current?.setOption(option, true);
  }, [option, theme]);
  useEffect(() => {
    const c = inst.current;
    if (!c || !onClick) return;
    c.on("click", onClick);
    return () => { c.off("click", onClick); };
  }, [onClick, theme]);
  return <div ref={ref} role="img" aria-label={label} style={{ height, width: "100%" }} />;
}

export const PALETTE = ["#2563eb", "#0f766e", "#15803d", "#b45309", "#7c3aed", "#475569", "#0e7490", "#be185d", "#4d7c0f", "#9a3412"];
