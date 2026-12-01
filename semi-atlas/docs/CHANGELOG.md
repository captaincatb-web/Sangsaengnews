# CHANGELOG

## 0.2.1 — 2026-12-01
- 설비 모델 49 추가(TEL 14: Tactras·Episode UL·Certas LEAGA·LITHIUS 계열·TELINDY 계열 / KLA 35: 39xx·29xx·C30x·Voyager·Puma·8 Series·Surfscan·eSL10·eDR·Archer) → 99
- 기업 중복 2건 정리(원익QnC=원익큐엔씨, Merck Group≠EMD Electronics), 검증 스크립트에 이름·별칭 중복 검사 추가
- DART 사업보고서 'II. 사업의 내용'으로 후보 95건 확인 → 품목명 등장 40건 중 발췌문 검토로 25건 채택(VERIFIED), 15건 제외(경력·R&D·원재료 매입·디스플레이 장비 문맥 등), 검토표 `data/review/dart-product-check.csv`

## 0.2.0 — 2026-12-01
- 설비 모델 50(ASML 19, Lam Research 31) — 제조사 공식 제품 페이지 URL·확인일
- 모델별 적용 부품 18(VERIFIED): Kiyo 계열 정전척, NXE 계열 EUV 광원·미러·웨이퍼 스테이지·이송 로봇
- 공식 홈페이지 근거 관계 58(VERIFIED) + 공급사 자기 기재 거래 3(REPORTED), 근거 URL·인용·검증일
- 공식 근거 글로벌 기업 8 추가(TI·onsemi·Qorvo·ADI·Skyworks·Infineon·Wolfspeed·Soitec), Micron·Microchip 공식 법인명 별칭
- 시설 매칭 개선: 위험 단어 제거 중단, 동명 기업 자동 연결 중단, 지역 법인 추정은 CANDIDATE, 연결 방식 화면 표시, 0.1.1 신규 73건 검토 목록
- 출처·관계 라이선스 메타데이터, 공개용 빌드(비상업·내부 자료 제외) 분리
- 0.1.1 문서의 시설 연결 내역(접미어 64·지역 법인 9) 오기 정정 → 정규화 56·지역 법인 8·별칭 9

## 0.1.1 — 2026-12-01
- 시설–기업 연결 확대: 법인 접미어(Inc·Corp 등)·에스케이/SK 표기·지역 법인(America·US) 차이를 허용해 343 → 416곳. 연결 방식(match)을 시설에 기록
- 일반 구성 규칙 정정: 정전척·게이트 밸브를 웨이퍼 이송 모듈에서 제외(CMP·트랙 등 오연결 제거), 프로브카드·테스트 소켓·번인 보드는 테스트 장비 전용, 단결정 성장·RTP·이온 주입·본딩·전해 도금의 플라즈마/배치 부품 제외
- 소부장 정보 '반도체 공급망 지도'에 장비 구성 해부도·원재료 → 소재 표로 분류 반영

## 0.1.0 — 2026-12-01 (Phase 1)
- 설계 문서(PRD·DATA_MODEL·TAXONOMY·DESIGN·SOURCES·DATA_QUALITY·ACCEPTANCE), CLAUDE.md
- 분류 체계: 공정 86(5단계) · 설비 82 · 모듈 13 · 부품 120 · 소재 81 · 원자재 45 · 기술 12
- 데이터 빌드(`build_db.py`)·검증(`validate_db.py`): CSET·DART·사업장 위치·사이트 분류·조사 후보 통합 → 기업 691, 관계 4,972, 점유율 1,224, 시설 4,724
- 화면: 01~09 메뉴, 트리·그래프·Matrix·표·지도, 통합 검색(별칭), 교차 필터, CSV/Excel
- 테스트: vitest 26, Playwright 32(axe 포함)
