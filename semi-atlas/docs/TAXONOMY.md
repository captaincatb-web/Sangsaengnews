# 분류 체계 (TAXONOMY)

원본: `data/sources/taxonomy/*.csv` (사람이 관리). 변경하면 `npm run data`로 DB 재생성.

## 공정 (processes.csv) — 5단계
| Level | 의미 | 예 |
|---|---|---|
| 1 | 산업 영역 | 반도체 제조 |
| 2 | 제조 단계 | 웨이퍼 제조 · 전공정 · 후공정 · 첨단 패키징 · 공통 인프라 |
| 3 | 주요 공정 | Photo · Etch · Diffusion/Thermal · Thin Film · Metal · Implant · CMP · Cleaning · Metrology |
| 4 | 세부 공정 | Dry Etch · ALD · TC Bonding … |
| 5 | 기술·적용 분야 | `technologies.csv`(HBM, EUV, GAA …)와 다대다 연결 |

Metal은 기능 분류(Barrier·Liner·Seed·Fill·Contact·Via·Interconnect·Electroplating)로 두고, 실제 적용 기술(PVD·CVD·ALD·CMP·ECP)과 `process_links`로 연결한다.

## TRACK 01
- 설비 분류 `equipment_categories.csv`: 대/중/소 3단(group·parent), CSET 품목 ID(cset_id)가 있으면 글로벌 점유율과 연결.
- 구성 모듈 `modules.csv`: Process Chamber … Control System (13종). 설비별 적용은 `equipment_module_map.csv`(GENERAL)로 따로 정의 — 모든 설비가 모든 모듈을 갖는다고 가정하지 않는다.
- 부품 분류 `part_categories.csv`: 14개 그룹(Chamber·Quartz·Silicon/SiC·Ceramic·RF/Power·Vacuum·Gas Control·Wafer Handling·Temperature·Optical·Mechanical·Chemical Control·Environmental·Service).

## TRACK 02
- 소재 `material_categories.csv`: Wafer · Photo · Deposition(Precursor·Target) · Process Gas · Bulk/Rare Gas · Wet Chemical · CMP · Packaging.
- 원자재 `raw_materials.csv`: Silicon·Polysilicon·Quartz·SiC·금속·Fluorspar·희귀가스 원료·고분자 수지 …
- 원재료 → 소재 `raw_material_dependency_map.csv`(정제·합성·가공).
- 경계 품목(예: CMP Pad, Quartz)은 역할로 분류하고 `cross_ref`로 교차 참조.

## Alias
모든 분류 CSV의 `aliases` 칸(세미콜론 구분)에 한글·영문·약어를 넣는다. 예) 정전척 → `ESC;Electrostatic Chuck;정전척`.
