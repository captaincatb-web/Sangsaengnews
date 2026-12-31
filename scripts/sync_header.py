#!/usr/bin/env python3
"""모든 화면의 머리글(<header class="krds-header">)을 홈 화면 머리글 하나로 맞춘다.

홈(index.html)의 머리글이 기준이다. 각 화면에서는 자기 메뉴에만 aria-current 를 붙인다.
사용: python scripts/sync_header.py  (검사만: --check)
"""
from __future__ import annotations

import json
import re
import sys
from html import unescape
from pathlib import Path
from urllib.parse import urljoin

SITE = Path(__file__).resolve().parents[1] / "site"
HEADER = re.compile(r'<header class="krds-header">.*?</header>', re.S)
OLD_FOOTER = re.compile(r'\n?[ \t]*<footer class="(?:krds-footer|home-footer|site-footer)">.*?</footer>', re.S)
FOOTER = """
  <footer class="site-footer">
    <div class="site-footer-inner">
      <div><strong>소부장 분석</strong><br>자료: 금융감독원 전자공시(DART) · 평일 자동 갱신 · 정보 제공 목적이며 투자 권유가 아닙니다.</div>
      <nav aria-label="바닥글 링크"><a href="guide.html">이용안내</a><a href="guide.html#notice">중요 안내사항</a><a href="https://dart.fss.or.kr" rel="noopener">DART 전자공시</a><a href="https://captaincatb-web.github.io/sobujang-news/">뉴스레터</a></nav>
    </div>
  </footer>"""
PAGES = ["index.html", "404.html", "companies.html", "analysis.html", "analysis2.html", "dashboard.html", "domestic.html",
         "compare.html", "pair-compare.html", "guide.html", "growth-comparison.html", "profile.html",
         "semiconductor-map.html", "workforce.html", "supply-chain.html", "management.html", "management-quarters.html", "lookup.html", "moafab.html", "search.html", "internal-tool.html", "stock-report.html", "games.html", "visitors.html", "videos.html", "board.html", "zhbm.html"]


def canonical() -> str:
    html = (SITE / "index.html").read_text(encoding="utf-8")
    head = HEADER.search(html).group(0)
    head = head.replace(' aria-current="page"', "").replace(' class="site-section-active"', "")
    return head


def for_page(template: str, page: str) -> str:
    head = template
    if page == "index.html":
        return head.replace('<a class="brand" href="./"', '<a class="brand" href="./" aria-current="page"', 1)
    target = f'<a href="{page}">'
    if target in head:
        head = head.replace(target, f'<a href="{page}" aria-current="page">', 1)
        # 하위 메뉴에 있으면 묶음도 활성 표시
        idx = head.index(f'<a href="{page}" aria-current="page">')
        start = head.rfind("<details>", 0, idx)
        end = head.rfind("</details>", 0, idx)
        if start > end:
            head = head[:start] + '<details class="site-section-active">' + head[start + len("<details>"):]
    return head


SITE_URL = "https://captaincatb-web.github.io/Sangsaengnews/"
TITLES = {  # 탭 제목을 주 메뉴 이름과 맞춘다
    "companies.html": "기업 프로필", "growth-comparison.html": "성장 분석", "pair-compare.html": "업체 비교", "management.html": "경영분석", "management-quarters.html": "연도·분기 실적", "moafab.html": "모아팹 기관",
    "compare.html": "해외 비교", "lookup.html": "여러 회사 한꺼번에 조회", "guide.html": "이용안내", "visitors.html": "방문자 현황", "board.html": "의견 게시판", "zhbm.html": "차세대 HBM 비교",
}
ICON = ("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='8' fill='%231f6f66'/%3E"
        "%3Crect x='9' y='9' width='14' height='14' rx='2' fill='none' stroke='white' stroke-width='2.4'/%3E%3Cpath d='M13 5v4M19 5v4M13 23v4M19 23v4M5 13h4M5 19h4M23 13h4M23 19h4' stroke='white' stroke-width='2'/%3E%3C/svg%3E")
META_MARK = "<!-- site-meta -->"
META_RE = re.compile(r"\n?\s*<!-- site-meta -->.*?<!-- /site-meta -->", re.S)


def head_meta(html: str, page: str) -> str:
    """파비콘·테마 색·공유 미리보기(Open Graph)·정식 주소를 모든 화면에 같은 형식으로 넣는다."""
    if page in TITLES:
        html = re.sub(r"<title>[^<]*</title>", f"<title>{TITLES[page]} | 소부장 분석</title>", html, count=1)
    html = META_RE.sub("", html)
    html = re.sub(r'\s*<link rel="icon" href="[^"]*">', "", html)
    title = re.search(r"<title>([^<]*)</title>", html).group(1)
    desc_m = re.search(r'<meta name="description" content="([^"]*)"', html)
    desc = desc_m.group(1) if desc_m else "반도체 소재·부품·장비 기업의 공시·실적·사업장을 한곳에서 봅니다."
    url = SITE_URL + ("" if page == "index.html" else page)
    meta = (f'\n  {META_MARK}\n  <link rel="icon" href="{ICON}">\n'
            '  <meta name="theme-color" content="#f5f2ea" media="(prefers-color-scheme: light)">\n'
            '  <meta name="theme-color" content="#0e1512" media="(prefers-color-scheme: dark)">\n'
            f'  <link rel="canonical" href="{url}">\n'
            '  <meta property="og:type" content="website">\n  <meta property="og:site_name" content="소부장 분석">\n'
            '  <meta property="og:locale" content="ko_KR">\n'
            f'  <meta property="og:title" content="{title}">\n  <meta property="og:description" content="{desc}">\n'
            f'  <meta property="og:url" content="{url}">\n  <meta name="twitter:card" content="summary">\n  <!-- /site-meta -->')
    i = html.index("</title>") + len("</title>")
    html = html[:i] + meta + html[i:]
    # 본문 바로가기: 없는 화면에 넣는다(본문 id 에 맞춤)
    if 'class="skip"' not in html:
        m = re.search(r'<main[^>]*\bid="([^"]+)"', html)
        if m:
            html = re.sub(r"(<body[^>]*>)", rf'\1\n  <a class="skip" href="#{m.group(1)}">본문 바로가기</a>', html, count=1)
    return html


SHARED_NAV = SITE / "shared-nav.js"
SHARED_NAV_JS = """/* 자동 생성: scripts/sync_header.py (직접 고치지 않는다. 원본은 index.html 의 주 메뉴)
   뉴스레터(sobujang-news)와 실리콘 서재(vibe-coding-lecture)가 이 파일을 불러 주 메뉴를 본 사이트와 같게 맞춘다.
   이 파일을 못 불러오면 각 사이트에 적힌 메뉴가 그대로 보인다. */
(() => {
  "use strict";
  const MENU = __MENU__;
  const list = document.querySelector(".site-head nav.gnb > .site-primary");
  if (!list) return;
  const caret = list.querySelector("summary .caret");
  const active = list.querySelector(".site-section-active > summary");
  const activeLabel = active ? active.textContent.trim() : "";
  const here = new URL(location.href);
  const pathOf = (url) => url.origin + url.pathname.replace(/index\\.html$/, "");
  const same = (a, b) => pathOf(a) === pathOf(b) && a.search === b.search;
  // 이 사이트에만 있는 항목(data-nav-own)은 남긴다
  const own = [...list.querySelectorAll("a[data-nav-own]")];
  function link(item) {
    const url = new URL(item.href), a = document.createElement("a");
    // 같은 화면 안의 이동은 #주소로 바꿔 새로고침 없이 연다
    const inPage = list.dataset.navInpage !== undefined && same(url, here);
    a.href = inPage ? url.hash || "#" : item.href;
    a.textContent = item.label;
    if (!inPage && !url.hash && same(url, here)) a.setAttribute("aria-current", "page");
    return a;
  }
  const next = MENU.map((m) => {
    const li = document.createElement("li");
    if (!m.items) { li.append(link(m)); return li; }
    li.className = "site-menu-section";
    const details = document.createElement("details"), summary = document.createElement("summary"), sub = document.createElement("ul");
    summary.append(m.label + " ");
    if (caret) summary.append(caret.cloneNode(true));
    sub.className = "site-subnav";
    for (const item of m.items) { const row = document.createElement("li"); row.append(link(item)); sub.append(row); }
    if (m.label === activeLabel) {
      details.className = "site-section-active";
      for (const a of own) { const row = document.createElement("li"); row.append(a); sub.append(row); }
    }
    details.append(summary, sub);
    li.append(details);
    return li;
  });
  list.replaceChildren(...next);
})();
"""


def shared_nav(template: str) -> str:
    """홈의 주 메뉴를 다른 두 사이트가 읽을 자료로 만든다(주소는 전체 주소로)."""
    nav = re.search(r'<ul class="site-primary">(.*)</ul>\s*</nav>', template, re.S).group(1)
    menu = []
    for m in re.finditer(r'<summary>\s*([^<]+?)\s*<i.*?<ul class="site-subnav">(.*?)</ul>|<li><a href="([^"]+)">([^<]+)</a></li>', nav, re.S):
        if m[1]:
            items = [{"label": unescape(t), "href": urljoin(SITE_URL, unescape(h))} for h, t in re.findall(r'<a href="([^"]+)">([^<]+)</a>', m[2])]
            menu.append({"label": unescape(m[1]), "items": items})
        else:
            menu.append({"label": unescape(m[4]), "href": urljoin(SITE_URL, unescape(m[3]))})
    return SHARED_NAV_JS.replace("__MENU__", json.dumps(menu, ensure_ascii=False, indent=1))


def main() -> int:
    check = "--check" in sys.argv
    template = canonical()
    stale = []
    nav_js = shared_nav(template)
    if not SHARED_NAV.exists() or SHARED_NAV.read_text(encoding="utf-8") != nav_js:
        stale.append(SHARED_NAV.name)
        if not check:
            SHARED_NAV.write_text(nav_js, encoding="utf-8")
    for page in PAGES:
        path = SITE / page
        html = path.read_text(encoding="utf-8")
        if not HEADER.search(html):
            continue
        new = HEADER.sub(lambda _m: for_page(template, page), html, count=1)
        new = head_meta(new, page)
        if page != "internal-tool.html" and "</main>" in new:
            new = OLD_FOOTER.sub("", new)
            i = new.rindex("</main>") + len("</main>")
            if new[i:].lstrip().startswith("</div>"):  # 왼쪽 메뉴 틀(.with-side) 밖에 둔다
                i = new.index("</div>", i) + len("</div>")
            new = new[:i] + FOOTER + new[i:]
        if new != html:
            stale.append(page)
            if not check:
                path.write_text(new, encoding="utf-8")
    # 목록에 없는 화면(생활 통계·SCM 등)은 바닥글·공유 정보는 그대로 두고 머리글만 맞춘다
    for path in sorted(SITE.glob("*.html")):
        if path.name in PAGES:
            continue
        html = path.read_text(encoding="utf-8")
        new = HEADER.sub(lambda _m: for_page(template, path.name), html, count=1)
        if new != html:
            stale.append(path.name)
            if not check:
                path.write_text(new, encoding="utf-8")
    if check and stale:
        print("머리글이 홈과 다른 화면:", ", ".join(stale))
        return 1
    print("머리글 동기화:", ", ".join(stale) if stale else "변경 없음")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
