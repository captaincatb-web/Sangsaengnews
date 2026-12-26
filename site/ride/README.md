# 세계 도시 라이딩

주소: `https://captaincatb-web.github.io/Sangsaengnews/ride/` (주 메뉴 › 게임 › 세계 도시 라이딩)

전 세계 50개 도시를 자전거로 달리는 3D 화면입니다. 빌드 과정 없이 정적 파일로 동작합니다.

- `c/*.json.gz`, `city.json.gz`(뉴욕), `seoul.json.gz`, `bundang.json.gz`: 도시별 도로·건물·물·공원. 브라우저에서 압축을 풉니다(Safari 16.4 이상, 최신 Chrome·Edge·Firefox).
- `places.js`, `cities.js`: 도시 설정과 명소, `world.js`: 도시 생성, `shaders.js`: 재질, `game.js`: 조작과 화면

## 자료와 라이선스
- 도시 지도: © OpenStreetMap contributors, Overture Maps Foundation (ODbL). 가공본도 ODbL을 따릅니다.
- 뉴욕: NYC Open Data
- 지구본 윤곽: Natural Earth (퍼블릭 도메인)
- `three.min.js`: three.js r147 (MIT)
- 외벽·간판·보행자·차량과 데이터 범위 밖 건물은 가상이며, 일부 건물 높이는 추정입니다.
