import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildAtlas, concentration, descendants, ancestors, makersOf, search } from "../src/services/db";
import { toCsv } from "../src/utils/export";
import type { DB } from "../src/types/db";

const db: DB = JSON.parse(readFileSync(new URL("../public/data/db.json", import.meta.url), "utf-8"));
const a = buildAtlas(db);

describe("검색(Alias)", () => {
  for (const q of ["ESC", "정전척", "Electrostatic Chuck", "e-chuck"]) {
    it(`'${q}' → 정전척`, () => expect(search(a, q)[0]?.id).toBe("PT-CH-ESC"));
  }
  it("기업 영문명 검색", () => expect(search(a, "Lam Research")[0]?.kind).toBe("company"));
  it("소재 약어 검색(NF3)", () => expect(search(a, "NF3").some((e) => e.id === "MT-GS-NF3")).toBe(true));
  it("한글 기업 검색(원익IPS)", () => expect(search(a, "원익IPS")[0]?.name).toBe("원익IPS"));
});

describe("분류 체계", () => {
  it("공정 5단계 모두 존재", () => expect(new Set(db.processes.map((p) => p.level))).toEqual(new Set([1, 2, 3, 4, 5])));
  it("필수 전공정 9종", () => {
    for (const id of ["P-PHOTO", "P-ETCH", "P-DIFF", "P-DEPO", "P-METAL", "P-IMP", "P-CMP", "P-CLEAN", "P-METRO"]) expect(a.byId.has(id)).toBe(true);
  });
  it("구성 모듈 13종", () => expect(db.modules.length).toBe(13));
  it("부품 분류 100종 이상(하위)", () => expect(db.part_categories.filter((p) => p.parent_id).length).toBeGreaterThanOrEqual(100));
  it("상하위 탐색", () => {
    expect(descendants(a, "EQ-ETCH")).toContain("EQ-ETCH-DIEL");
    expect(ancestors(a, "P-ETCH-COND")).toEqual(["P-SEMI", "P-FE", "P-ETCH", "P-ETCH-DRY"]);
  });
});

describe("데이터 원칙", () => {
  it("SAMPLE 데이터가 실제 DB에 없음", () => expect(JSON.stringify(db)).not.toContain('"SAMPLE"'));
  it("기업 생산 관계는 GENERAL 아님", () =>
    expect(db.relations.filter((r) => r.type.startsWith("COMPANY_MANUFACTURES") && r.status === "GENERAL")).toHaveLength(0));
  it("기업 간 거래는 근거(VERIFIED/REPORTED)만", () =>
    expect(db.relations.filter((r) => r.type === "COMPANY_SUPPLIES_TO_COMPANY" && !["VERIFIED", "REPORTED"].includes(r.status))).toHaveLength(0));
  it("모든 관계에 출처·확인일", () => expect(db.relations.every((r) => r.source_id && r.checked)).toBe(true));
  it("관계 끝점이 모두 존재", () => expect(db.relations.filter((r) => !a.byId.has(r.from) || !a.byId.has(r.to))).toHaveLength(0));
  it("원자재는 설비·부품에 직접 연결하지 않음(Track 분리)", () =>
    expect(db.relations.filter((r) => r.from.startsWith("RM-") && /^(EQ|PT|MD)-/.test(r.to))).toHaveLength(0));
  it("설비 모델은 공식 출처 URL 필수", () => expect(db.equipment_models.every((m) => m.source_url)).toBe(true));
  it("합계용 가상 공급자는 기업이 아님", () => expect(db.companies.some((c) => c.name_en === "Various companies")).toBe(false));
  it("기업 식별 상태와 출처", () => expect(db.companies.every((c) => c.source_ids.length > 0)).toBe(true));
});

describe("위험 지표", () => {
  const conc = concentration(a);
  it("HHI는 기업 점유율 합계 95% 이상에서만", () => expect(conc.filter((c) => c.hhi != null && c.companySum < 95)).toHaveLength(0));
  it("HHI 범위", () => expect(conc.every((c) => c.hhi == null || (c.hhi >= 0 && c.hhi <= 10000))).toBe(true));
});

describe("역방향 탐색", () => {
  it("정전척 → 사용 설비 유형", () => expect((a.inc.get("PT-CH-ESC") ?? []).some((r) => r.type === "EQUIPMENT_USES_PART_CATEGORY")).toBe(true));
  it("식각 장비 생산 기업(하위 포함)", () => expect(new Set(makersOf(a, "EQ-ETCH").map((r) => r.from)).size).toBeGreaterThan(5));
});

describe("내려받기", () => {
  it("CSV 이스케이프", () => {
    const csv = toCsv([{ a: 'x,"y"', b: 1 }], [{ key: "a", label: "A", get: (r) => r.a }, { key: "b", label: "B", get: (r) => r.b }]);
    expect(csv).toBe('﻿A,B\n"x,""y""",1');
  });
});
