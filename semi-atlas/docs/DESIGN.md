# 디자인 (DESIGN)

## 원칙
- 데이터 탐색 도구. 장식보다 밀도와 연결(클릭 → 다음 화면).
- 모든 관계 옆에 상태 배지와 출처 링크. 일반 지식(GENERAL)과 근거 있는 관계를 시각적으로 구분.
- 미구현 기능은 "구현 예정" 상자로 표시.

## 색
| 용도 | 색 |
|---|---|
| 배경 | 흰색 · slate-50 |
| 사이드바 | 딥 네이비 `#0b1f3a` |
| 강조 | 블루 `#2563eb` |
| 설비 | Blue `#2563eb` |
| 부품 | Teal `#0f766e` |
| 소재 | Green `#15803d` |
| 원자재 | Amber `#b45309` |
| 기업 | Slate `#475569` |
| 위험 | Red `#b91c1c` / Orange `#c2410c` |
| 미확인 | Gray `#6b7280` |

상태 배지: VERIFIED 파랑 · REPORTED 청록 · GENERAL 회색 · CANDIDATE 호박 · UNKNOWN 회색 · SAMPLE 자주.
그래프 선: 실선 = 검증·보고, 점선 = 일반, 점점선 = 후보.

## 보기 방식
트리(분류 드릴다운) · 그래프(Cytoscape: 계층/동심원/힘 배치) · Matrix(ECharts 히트맵) · 표(정렬·검색·CSV/Excel) · 지도(ECharts geo + world-atlas 110m).

## 레이아웃
- 왼쪽 메뉴 01~09, 접기 버튼(데스크톱), 햄버거(모바일 ≤768px).
- 상단 통합 검색(한글·영문·약어 별칭).
- 본문 최대 폭 1400px, 카드 기반.

## 접근성
- 본문 바로가기, 시맨틱 역할(tree, tablist, search), aria-pressed/selected.
- 본문 링크 밑줄, 대비 WCAG AA(axe 점검 통과).
- 차트·그래프는 role="img"와 설명 레이블, 같은 정보를 표로도 제공.
