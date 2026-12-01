// 표 데이터 내려받기(CSV · Excel). 화면에 보이는 필터 결과를 그대로 내보낸다.
export interface Col<T> { key: string; label: string; get: (r: T) => string | number | null | undefined }

export function toCsv<T>(rows: T[], cols: Col<T>[]) {
  const esc = (v: unknown) => {
    const s = v == null ? "" : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return "﻿" + [cols.map((c) => esc(c.label)).join(","), ...rows.map((r) => cols.map((c) => esc(c.get(r))).join(","))].join("\n");
}

function save(blob: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export function downloadCsv<T>(rows: T[], cols: Col<T>[], name: string) {
  save(new Blob([toCsv(rows, cols)], { type: "text/csv;charset=utf-8" }), `${name}.csv`);
}

export async function downloadXlsx<T>(rows: T[], cols: Col<T>[], name: string) {
  const { default: writeXlsxFile } = await import("write-excel-file");
  const data = [
    cols.map((c) => ({ value: c.label, fontWeight: "bold" as const })),
    ...rows.map((r) => cols.map((c) => {
      const v = c.get(r);
      return typeof v === "number" ? { type: Number, value: v } : { type: String, value: v == null ? "" : String(v) };
    })),
  ];
  await writeXlsxFile(data as never, { fileName: `${name}.xlsx` });
}
