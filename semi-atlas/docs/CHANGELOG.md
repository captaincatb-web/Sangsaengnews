# CHANGELOG

## 0.1.0 — 2026-12-01 (Phase 1)
- 설계 문서(PRD·DATA_MODEL·TAXONOMY·DESIGN·SOURCES·DATA_QUALITY·ACCEPTANCE), CLAUDE.md
- 분류 체계: 공정 86(5단계) · 설비 82 · 모듈 13 · 부품 120 · 소재 81 · 원자재 45 · 기술 12
- 데이터 빌드(`build_db.py`)·검증(`validate_db.py`): CSET·DART·사업장 위치·사이트 분류·조사 후보 통합 → 기업 691, 관계 5,465, 점유율 1,224, 시설 4,724
- 화면: 01~09 메뉴, 트리·그래프·Matrix·표·지도, 통합 검색(별칭), 교차 필터, CSV/Excel
- 테스트: vitest 26, Playwright 32(axe 포함)
