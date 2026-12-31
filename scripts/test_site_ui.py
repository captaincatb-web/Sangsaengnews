#!/usr/bin/env python3
"""Static regression checks for shared navigation, page markup and freshness UI."""
from __future__ import annotations

import re
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SITE = ROOT / "site"
# These are the six primary pages that expose the shared sidebar navigation.
PAGES = ["companies.html", "analysis2.html", "dashboard.html", "domestic.html", "compare.html", "pair-compare.html", "management.html", "management-quarters.html", "moafab.html", "guide.html", "growth-comparison.html"]
AUXILIARY_PAGES = ["profile.html", "analysis.html", "index.html", "semiconductor-map.html", "search.html"]
EXPECTED_LABELS = ["기업 프로필 목록", "8그룹 · 모아팹 기관", "OpenDART 기업 공시", "프로필 보는 법", "여러 회사 한꺼번에 조회", "소부장 경영 정보", "경영분석(구분별 비교)", "연도·분기 실적(국내업체)", "성장 분석", "국내 소부장", "해외 비교", "업체 비교", "종목 리포트", "반도체 산업지도", "한국 산업지도", "반도체 공급망 지도", "SEMI ATLAS", "인력 이동 흐름", "지역별 기업 본사 지도", "이번 주 소식", "전체 주차", "올해 대시보드", "수집 품질", "반도체 공정 지도", "기술 백과", "학습 랩", "학습 경로·용어집", "차세대 HBM 비교", "반도체 영상", "실리콘 서재", "기업 서가", "교과서 책장", "통합 탐색", "주간 자료", "생활 통계", "쉼터 둘러보기", "달토끼 떡 대작전", "눈보라 기지", "푸른 망루", "서핑 게임", "세계 도시 라이딩", "이용안내", "의견 게시판", "방문자 현황"]
SCM_LINK = ("scm.html", "SCM 분석")
LATEST_NEWS_LINK = ("https://captaincatb-web.github.io/sobujang-news/latest.html", "이번 주 소식")
NEWSLETTER_LINK = ("https://captaincatb-web.github.io/sobujang-news/", "전체 주차")
REQUIRED_ASSETS = ["navigation.shared.css", "data-status.css", "data/status.js", "data-status.js"]
HOME_LINK = re.compile(r'<a class="brand" href="\./"[^>]* aria-label="소부장 정보 홈"[^>]*>.*?<span class="brand-name">소부장 정보</span></a>')


class PageParser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.body_open = 0
        self.body_close = 0
        self.in_gnb = False
        self.in_anchor = False
        self.anchor_text = []
        self.gnb_links = []

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "body":
            self.body_open += 1
        if tag == "nav" and "gnb" in attrs.get("class", "").split():
            self.in_gnb = True
        if self.in_gnb and tag == "a":
            self.in_anchor = True
            self.anchor_text = []
            self.anchor_href = attrs.get("href", "")

    def handle_endtag(self, tag):
        if tag == "body":
            self.body_close += 1
        if self.in_gnb and tag == "a" and self.in_anchor:
            label = re.sub(r"\s+", " ", "".join(self.anchor_text)).strip()
            self.gnb_links.append((self.anchor_href, label))
            self.in_anchor = False
        if self.in_gnb and tag == "nav":
            self.in_gnb = False

    def handle_data(self, data):
        if self.in_gnb and self.in_anchor:
            self.anchor_text.append(data)


def inspect_page(page: str, *, require_sidebar: bool):
    path = SITE / page
    assert path.exists(), f"Missing page: {page}"
    html = path.read_text(encoding="utf-8")
    parser = PageParser()
    parser.feed(html)
    assert parser.body_open == 1 and parser.body_close == 1, f"{page}: expected exactly one body pair"
    labels = [label for _, label in parser.gnb_links]
    assert labels == EXPECTED_LABELS, f"{page}: GNB labels/order mismatch: {labels}"
    assert SCM_LINK not in parser.gnb_links, f"{page}: SCM 분석은 비공개(메뉴에서 제외)"
    assert NEWSLETTER_LINK in parser.gnb_links, f"{page}: incorrect newsletter link"
    assert LATEST_NEWS_LINK in parser.gnb_links, f"{page}: incorrect latest newsletter link"
    assert "navigation.shared.css" in html, f"{page}: shared GNB stylesheet missing"
    assert len(HOME_LINK.findall(html)) == 1, f"{page}: visible home link missing"
    if require_sidebar:
        assert "sidebar.shared.css" in html, f"{page}: missing shared sidebar stylesheet"
        for asset in REQUIRED_ASSETS[1:]:
            assert asset in html, f"{page}: missing {asset}"


for page in PAGES:
    inspect_page(page, require_sidebar=True)

for page in AUXILIARY_PAGES:
    inspect_page(page, require_sidebar=False)

# 주 메뉴가 있는 모든 화면은 같은 메뉴를 쓴다(목록에서 빠진 화면이 뒤처지지 않게)
for path in sorted(SITE.glob("*.html")):
    text = path.read_text(encoding="utf-8")
    if 'class="gnb' in text:
        every = PageParser()
        every.feed(text)
        assert [label for _, label in every.gnb_links] == EXPECTED_LABELS, f"{path.name}: GNB labels/order mismatch"

utility_html = (SITE / "internal-tool.html").read_text(encoding="utf-8")
utility_parser = PageParser()
utility_parser.feed(utility_html)
assert utility_parser.body_open == 1 and utility_parser.body_close == 1, "internal-tool.html: expected exactly one body pair"
assert [label for _, label in utility_parser.gnb_links] == EXPECTED_LABELS, "internal-tool.html: GNB labels/order mismatch"
assert NEWSLETTER_LINK in utility_parser.gnb_links, "internal-tool.html: incorrect newsletter link"
assert LATEST_NEWS_LINK in utility_parser.gnb_links, "internal-tool.html: incorrect latest newsletter link"
assert "navigation.shared.css" in utility_html, "internal-tool.html: shared GNB stylesheet missing"
assert len(HOME_LINK.findall(utility_html)) == 1, "internal-tool.html: visible home link missing"

compare = (SITE / "compare.html").read_text(encoding="utf-8")
assert compare.count("<body") == 1, "compare.html: duplicate body tag remains"

analysis_html = (SITE / "analysis2.html").read_text(encoding="utf-8")
analysis_js = (SITE / "analysis.js").read_text(encoding="utf-8")
tab_ids = re.findall(r'data-tab="([^"]+)"', analysis_html)
assert len(tab_ids) == 4 and all(f'id="{tab_id}"' in analysis_html for tab_id in tab_ids), "Growth analysis tab/panel mapping is incomplete"
for feature in ["ArrowRight", "ArrowLeft", "Home", "End", "hashchange", "aria-controls", "scrollIntoView"]:
    assert feature in analysis_js, f"analysis.js: missing accessible tab behavior {feature}"

nav_css = (SITE / "navigation.shared.css").read_text(encoding="utf-8")
side_css = (SITE / "sidebar.shared.css").read_text(encoding="utf-8")
assert "font-size: 15px !important" in nav_css and "scroll-snap-type" in nav_css, "GNB common styles are incomplete"
assert "overflow-x: auto" in side_css and "scroll-snap-type: x proximity" in side_css, "Mobile sidebar horizontal scrolling is missing"
assert "min-height: 64px" in side_css and "flex: 1 1 0; min-width: 50px" in side_css, "Mobile sidebar items must share the width (fit on one screen) with usable touch targets"

status_builder = (ROOT / "scripts" / "build_data_status.py").read_text(encoding="utf-8")
assert r'window\.' in status_builder, "Data status builder must match JavaScript window.NAME assignments"
status_script = (SITE / "data-status.js").read_text(encoding="utf-8")
assert "SITE_DATA_STATUS" in status_script and "insertAdjacentElement" in status_script, "Shared data-status renderer is incomplete"
status_manifest = (SITE / "data" / "status.js").read_text(encoding="utf-8")
assert "SITE_DATA_STATUS" in status_manifest, "Data-status manifest is missing"

# Layout regressions seen on the live site (2026-11-02): with the sidebar spanning rows 1-30 the header and
# main content of body.db pages were auto-placed below it, and the growth-analysis filters became a 1-column wall.
assert re.search(r"body\.db > \.krds-header\s*\{[^}]*grid-row:\s*1", side_css), "body.db header must stay on grid row 1"
assert re.search(r"body\.db > \.site-side\s*\{[^}]*grid-row:\s*2", side_css), "body.db sidebar must start on grid row 2 (below the header)"
assert re.search(r"body\.db > \.db-main\s*\{[^}]*grid-row:\s*2", side_css), "body.db main content must sit on grid row 2"
assert "main.pg-page .table-wrap { margin-inline: 0" in side_css, "Mobile table wrappers must not extend past the page padding"
theme_css = (SITE / "theme.page.css").read_text(encoding="utf-8")
assert ".an2-body > .an2-details .an-filter-grid" in theme_css, "Growth analysis filter card layout is missing"
assert "padding-inline: 0" in nav_css and "nav.gnb > .inner" in nav_css, "GNB inner wrapper must not add extra padding"

# 기업 현황·성장 분석·이용 안내(main.pg-page)는 소부장 경영 정보(body.db)와 같은 치수: 사이드바 왼쪽 끝, 본문 좌우 여백·최대폭 1600px 동일
assert re.search(r"main\.pg-page\s*\{[^}]*max-width:\s*none[^}]*padding:\s*0", side_css), "main.pg-page must not inset the sidebar (same as body.db)"
assert "--pg-gutter: clamp(20px, 2.2vw, 36px)" in side_css and "1600px - 2 * var(--pg-gutter)" in side_css, "main.pg-page content width must match .db-main"

# 반도체 영상: 화면에 적힌 영상·첫 화면 이미지 파일이 실제로 있고 자동 재생하지 않는다
inspect_page("board.html", require_sidebar=False)
inspect_page("zhbm.html", require_sidebar=False)
inspect_page("videos.html", require_sidebar=False)
videos_html = (SITE / "videos.html").read_text(encoding="utf-8")
video_files = re.findall(r'(?:src|poster|data-clip)="(videos/[^"]+)"', videos_html)
assert len(video_files) >= 4 and all((SITE / f).is_file() for f in video_files), f"videos.html: missing video files: {video_files}"
assert "autoplay" not in videos_html and 'preload="none"' in videos_html, "videos.html: videos must not load or play before the user asks"
import build_videos  # noqa: E402  (같은 scripts 폴더)
assert f"<!-- videos -->\n{build_videos.body()}\n    <!-- /videos -->" in videos_html, "videos.html: run python3 scripts/build_videos.py"
video_ids = [v["id"] for v in build_videos.DATA["videos"]]
for v in build_videos.DATA["videos"]:
    marks = [t for t, _ in v.get("chapters", [])]
    assert marks == sorted(set(marks)) and all(t < v["seconds"] for t in marks), f"videos.html: bad chapter times in {v['id']}"
study_links = [i[0] for _, items in build_videos.DATA["study"]["steps"] for i in items]
assert len(study_links) == len(set(study_links)) and all(u.startswith("https://") for u in study_links), "videos.html: bad study links"
assert len(video_ids) == len(set(video_ids)) and all(f'id="{i}-view"' in videos_html for i in video_ids), "videos.html: duplicate or missing video"

print("PASS: six primary pages, auxiliary GNB, HTML body structure, growth tabs, mobile scrolling and data status")
