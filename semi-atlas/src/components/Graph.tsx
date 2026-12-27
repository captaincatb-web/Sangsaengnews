import { useEffect, useRef } from "react";
import cytoscape from "cytoscape";
import { KIND_COLOR } from "./ui";
import { token, useTheme } from "../hooks/useTheme";
import type { Kind } from "../types/db";

export interface GNode { id: string; label: string; kind: Kind; root?: boolean }
export interface GEdge { id: string; source: string; target: string; label?: string; status?: string }

const DASH: Record<string, string> = { GENERAL: "dashed", CANDIDATE: "dotted" };

export function Graph({ nodes, edges, height = 520, onSelect, layout = "breadthfirst", label }: {
  nodes: GNode[]; edges: GEdge[]; height?: number; onSelect?: (id: string) => void; layout?: "breadthfirst" | "concentric" | "cose"; label: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const theme = useTheme();
  useEffect(() => {
    const cy = cytoscape({
      container: ref.current,
      elements: [
        ...nodes.map((n) => ({ data: { id: n.id, label: n.label, color: KIND_COLOR[n.kind], root: n.root ? 1 : 0 } })),
        ...edges.map((e) => ({ data: { id: e.id, source: e.source, target: e.target, label: e.label ?? "", line: DASH[e.status ?? ""] ?? "solid" } })),
      ],
      style: [
        { selector: "node", style: { "background-color": "data(color)", label: "data(label)", color: token("text"), "font-size": 10, "text-valign": "bottom", "text-margin-y": 4, width: 18, height: 18, "text-wrap": "ellipsis", "text-max-width": "110px" } as any },
        { selector: "node[root = 1]", style: { width: 30, height: 30, "border-width": 3, "border-color": token("brand"), "font-weight": "bold", "font-size": 12 } as any },
        { selector: "edge", style: { width: 1.2, "line-color": token("text-3"), "target-arrow-color": token("text-3"), "target-arrow-shape": "triangle", "curve-style": "bezier", "line-style": "data(line)", "arrow-scale": 0.7 } as any },
        { selector: ":selected", style: { "border-width": 3, "border-color": "#f59e0b" } as any },
      ],
      layout: layout === "breadthfirst"
        ? ({ name: "breadthfirst", directed: true, spacingFactor: 1.1, roots: nodes.filter((n) => n.root).map((n) => n.id) } as any)
        : layout === "concentric"
          ? ({ name: "concentric", concentric: (n: any) => (n.data("root") ? 10 : 1), levelWidth: () => 1, minNodeSpacing: 18 } as any)
          : ({ name: "cose", animate: false, nodeRepulsion: 6000 } as any),
      wheelSensitivity: 0.25,
      maxZoom: 1.6,
    });
    if (onSelect) cy.on("tap", "node", (ev) => onSelect(ev.target.id()));
    return () => cy.destroy();
  }, [nodes, edges, layout, onSelect, theme]);
  return <div ref={ref} role="img" aria-label={label} className="rounded-md border border-slate-200 bg-surface" style={{ height }} />;
}
