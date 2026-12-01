import { useEffect, useRef } from "react";
import * as echarts from "echarts";

export function Chart({ option, height = 280, label, onClick }: { option: echarts.EChartsOption; height?: number; label: string; onClick?: (p: any) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const inst = useRef<echarts.ECharts | null>(null);
  useEffect(() => {
    inst.current = echarts.init(ref.current!, undefined, { renderer: "canvas" });
    const ro = new ResizeObserver(() => inst.current?.resize());
    ro.observe(ref.current!);
    return () => { ro.disconnect(); inst.current?.dispose(); };
  }, []);
  useEffect(() => {
    inst.current?.setOption(option, true);
  }, [option]);
  useEffect(() => {
    const c = inst.current;
    if (!c || !onClick) return;
    c.on("click", onClick);
    return () => { c.off("click", onClick); };
  }, [onClick]);
  return <div ref={ref} role="img" aria-label={label} style={{ height, width: "100%" }} />;
}

export const PALETTE = ["#2563eb", "#0f766e", "#15803d", "#b45309", "#7c3aed", "#475569", "#0e7490", "#be185d", "#4d7c0f", "#9a3412"];
