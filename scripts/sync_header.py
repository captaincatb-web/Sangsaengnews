#!/usr/bin/env python3
"""모든 화면의 머리글(<header class="krds-header">)을 홈 화면 머리글 하나로 맞춘다.

홈(index.html)의 머리글이 기준이다. 각 화면에서는 자기 메뉴에만 aria-current 를 붙인다.
사용: python scripts/sync_header.py  (검사만: --check)
"""
from __future__ import annotations

import re
import sys
from pathlib import Path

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
PAGES = ["index.html", "companies.html", "analysis.html", "analysis2.html", "dashboard.html", "domestic.html",
         "compare.html", "pair-compare.html", "guide.html", "growth-comparison.html", "profile.html",
         "semiconductor-map.html", "search.html", "internal-tool.html"]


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


def main() -> int:
    check = "--check" in sys.argv
    template = canonical()
    stale = []
    for page in PAGES:
        path = SITE / page
        html = path.read_text(encoding="utf-8")
        if not HEADER.search(html):
            continue
        new = HEADER.sub(lambda _m: for_page(template, page), html, count=1)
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
    if check and stale:
        print("머리글이 홈과 다른 화면:", ", ".join(stale))
        return 1
    print("머리글 동기화:", ", ".join(stale) if stale else "변경 없음")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
