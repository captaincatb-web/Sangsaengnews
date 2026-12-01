import { existsSync, readFileSync } from "node:fs";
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

describe("2단계: 공식 근거·설비 모델", () => {
  it("설비 모델은 제조사 공식 URL·제조사·설비 분류가 있음", () => {
    expect(db.equipment_models.length).toBeGreaterThan(0);
    for (const m of db.equipment_models) {
      expect(m.source_url).toMatch(/^https:\/\//);
      expect(a.byId.get(m.company_id ?? "")?.kind).toBe("company");
      expect(a.byId.has(m.equipment_category_id)).toBe(true);
    }
  });
  it("모델별 적용 부품은 근거 URL이 있는 VERIFIED (일반 구성과 분리)", () => {
    const r = db.relations.filter((x) => x.type === "EQUIPMENT_MODEL_USES_PART");
    expect(r.length).toBeGreaterThan(0);
    expect(r.every((x) => x.status === "VERIFIED" && x.evidence_url && x.from.startsWith("EM-"))).toBe(true);
    expect(db.relations.some((x) => x.type === "EQUIPMENT_USES_PART_CATEGORY" && x.status !== "GENERAL")).toBe(false);
  });
  it("공식 근거 VERIFIED 관계는 근거 URL·검증일 보유", () => {
    const v = db.relations.filter((x) => x.status === "VERIFIED");
    expect(v.length).toBeGreaterThan(0);
    expect(v.every((x) => x.evidence_url && x.verified_at)).toBe(true);
  });
  it("기업 간 거래는 REPORTED(공급사 자기 기재) 이상 + 근거 URL", () => {
    const r = db.relations.filter((x) => x.type === "COMPANY_SUPPLIES_TO_COMPANY");
    expect(r.every((x) => ["VERIFIED", "REPORTED"].includes(x.status) && x.evidence_url)).toBe(true);
  });
});

describe("시설–기업 매칭", () => {
  it("지역 법인 추정 연결은 CANDIDATE", () => {
    const r = db.relations.filter((x) => x.type === "COMPANY_OPERATES_FACILITY" && x.link_type === "subsidiary_inferred");
    expect(r.length).toBeGreaterThan(0);
    expect(r.every((x) => x.status === "CANDIDATE")).toBe(true);
  });
  it("동명 기업이 여럿이면 자동 연결하지 않음", () =>
    expect(db.facilities.filter((f) => f.link_type === "ambiguous" && f.company_id)).toHaveLength(0));
  it("위험 단어를 지워야만 맞는 이름은 연결하지 않음(Amkor Technology·Tokyo Electron US Holdings)", () => {
    for (const owner of ["Amkor Technology", "TOKYO ELECTRON US HOLDINGS", "ULVAC TECHNOLOGIES, INC."]) {
      expect(db.facilities.filter((f) => f.owner_name === owner && f.company_id)).toHaveLength(0);
    }
  });
});

describe("공개용 빌드", () => {
  const p = new URL("../public-build/data/db.json", import.meta.url);
  it.skipIf(!existsSync(p))("비상업(CSET)·내부 자료 제외", () => {
    const pub: DB = JSON.parse(readFileSync(p, "utf-8"));
    const sources = new Set(pub.sources.filter((s) => s.public_ok === "Y").map((s) => s.id));
    expect(pub.meta.profile).toBe("public");
    expect(pub.market_statistics).toHaveLength(0);
    expect(pub.cset_items).toHaveLength(0);
    for (const excluded of ["SRC-CSET", "SRC-SEGMENTS", "SRC-SPEC"]) expect(sources.has(excluded)).toBe(false);
    expect([...pub.relations, ...pub.facilities, ...pub.equipment_models, ...pub.collection_log]
      .every((r) => sources.has(r.source_id))).toBe(true);
    expect(pub.companies.every((c) => c.source_ids.every((s) => sources.has(s))
      && !c.cset_id && !c.segment && !c.segment_detail && c.identity_status !== "CANDIDATE")).toBe(true);
    expect(pub.meta.counts).toMatchObject({
      market_statistics: 0,
      companies: pub.companies.length,
      relations: pub.relations.length,
    });
  });
  it.skipIf(!existsSync(p))("공개 빌드의 공식 근거는 전체 빌드와 동일", () => {
    const pub: DB = JSON.parse(readFileSync(p, "utf-8"));
    const official = (data: DB) => data.relations.filter((r) => r.source_id === "SRC-OFFICIAL-WEB")
      .map((r) => ({ type: r.type, status: r.status, citation: r.evidence_url, verifiedAt: r.verified_at }));
    expect(official(pub)).toEqual(official(db));
    expect(pub.equipment_models.map((m) => m.id)).toEqual(db.equipment_models.map((m) => m.id));
    const wonik = pub.companies.find((c) => c.ticker === "074600");
    expect(wonik?.aliases).toContain("원익QnC");
    expect(pub.relations.filter((r) => r.from === wonik?.id && r.type === "COMPANY_SUPPLIES_TO_COMPANY")).toHaveLength(3);
  });
});

describe("DART 사업보고서 검증", () => {
  const dart = db.relations.filter((r) => r.source_id === "SRC-DART" && r.status === "VERIFIED");
  it("사업보고서 근거 관계는 접수번호 링크·발췌문 보유", () => {
    expect(dart.length).toBeGreaterThan(0);
    expect(dart.every((r) => /rcpNo=\d{14}/.test(r.evidence_url ?? "") && (r.evidence_text ?? "").length > 10)).toBe(true);
  });
  it("검증된 관계와 같은 후보 관계가 남아 있지 않음", () => {
    const v = new Set(db.relations.filter((r) => r.status === "VERIFIED").map((r) => `${r.type}|${r.from}|${r.to}`));
    expect(db.relations.filter((r) => r.status === "CANDIDATE" && v.has(`${r.type}|${r.from}|${r.to}`))).toHaveLength(0);
  });
});
