"""scripts/videos.json 으로 site/videos.html 본문을 만든다.

영상 추가: site/videos/<id>.mp4 와 <id>.webp(첫 화면, 720x1280),
clip/<id>.mp4(소리 없는 7초 미리보기, 540x720)를 넣고 videos.json 에 항목을 더한 뒤
`python3 scripts/build_videos.py` 를 실행한다. `--check` 는 페이지가 최신인지 확인만 한다.
"""
from __future__ import annotations

import json
import re
import sys
from html import escape
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PAGE = ROOT / "site" / "videos.html"
DATA = json.loads((ROOT / "scripts" / "videos.json").read_text(encoding="utf-8"))
MAIN = re.compile(r"<!-- videos -->.*?<!-- /videos -->", re.S)


def poster(v: dict, lazy: bool = True) -> str:
    load = ' loading="lazy" decoding="async"' if lazy else ""
    return (f'<span class="v-poster" data-clip="videos/clip/{v["id"]}.mp4"><img src="videos/{v["id"]}.webp" width="720" height="1280" alt=""{load}>'
            f'<span class="v-time"><i class="ph ph-play" aria-hidden="true"></i>{v["seconds"]}초</span></span>')


def hero(videos: list[dict]) -> str:
    """위쪽 넘김 화면: 글은 겹쳐 두고 포스터는 가운데와 양옆에 놓는다. 움직임은 videos.js 가 맡는다."""
    texts, deck, dots = [], [], []
    for i, v in enumerate(videos):
        on = " is-on" if i == 0 else ""
        side = "" if i == 0 else ' tabindex="-1" aria-hidden="true"'
        points = "".join(f"<li>{escape(p)}</li>" for p in v["points"][:3])
        texts.append(f"""        <div class="v-slide{on}" role="group" aria-roledescription="슬라이드" aria-label="{i + 1}/{len(videos)}">
          <h2>{escape(v['title'])}</h2>
          <p>{escape(v['lead'])}</p>
          <ul>{points}</ul>
          <a class="v-play" href="videos/{v['id']}.mp4" data-view="{v['id']}"><i class="ph ph-play" aria-hidden="true"></i>{v['seconds']}초 영상 보기</a>
        </div>""")
        deck.append(f"""        <a class="v-deck-item{on}" style="--o:{i if i < 4 else i - len(videos)}" href="videos/{v['id']}.mp4" data-view="{v['id']}" aria-label="{escape(v['title'])} 재생"{side}>{poster(v, lazy=i > 1)}</a>""")
        dots.append(f"""<button type="button" class="v-dot{on}" aria-label="{i + 1}번 영상: {escape(v['title'])}"><span></span></button>""")
    return f"""    <section class="v-hero" aria-roledescription="넘김 화면" aria-label="추천 영상">
      <div class="v-hero-in">
        <div class="v-slides">
{chr(10).join(texts)}
        </div>
        <div class="v-deck">
{chr(10).join(deck)}
        </div>
        <div class="v-ctrl" hidden>
          <button type="button" class="v-arrow" data-go="-1" aria-label="이전 영상"><i class="ph ph-caret-left" aria-hidden="true"></i></button>
          <div class="v-dots">{"".join(dots)}</div>
          <button type="button" class="v-arrow" data-go="1" aria-label="다음 영상"><i class="ph ph-caret-right" aria-hidden="true"></i></button>
          <button type="button" class="v-arrow v-auto" aria-label="자동 넘김 멈추기"><i class="ph ph-pause" aria-hidden="true"></i></button>
        </div>
      </div>
    </section>"""


def card(v: dict) -> str:
    return f"""        <li><a class="v-card" id="{v['id']}" href="videos/{v['id']}.mp4" data-view="{v['id']}">
          {poster(v)}
          <strong>{escape(v['title'])}</strong>
          <span class="v-sub">{escape(v['lead'])}</span>
        </a></li>"""


def view(v: dict) -> str:
    points = "".join(f"<li>{escape(p)}</li>" for p in v["points"])
    sources = "".join(f'<li><a href="{escape(u)}" rel="noopener">{escape(t)}</a></li>' for u, t in v["sources"])
    title = escape(v["title"])
    book = f'<p class="v-book"><a href="{escape(v["book"])}"><i class="ph ph-book-open" aria-hidden="true"></i> 책으로 자세히 읽기</a></p>' if v.get("book") else ""
    return f"""    <dialog class="v-view" id="{v['id']}-view" aria-labelledby="{v['id']}-title">
      <div class="v-stage">
        <video controls playsinline preload="none" width="720" height="1280" poster="videos/{v['id']}.webp" aria-label="{title}">
          <source src="videos/{v['id']}.mp4" type="video/mp4">
        </video>
      </div>
      <div class="v-text">
        <h2 id="{v['id']}-title">{title}</h2>
        <p class="v-lead">{escape(v['lead'])}</p>
        <ul class="v-points">{points}</ul>
        {book}
        <p class="v-note">{escape(v['note'])}</p>
        <details><summary>영상 대본</summary><p>{escape(v['script'])}</p></details>
        <details><summary>자료 출처</summary><ul>{sources}</ul></details>
        <p class="v-note">{v['seconds']}초 · 자막 포함 · 합성 음성</p>
        <button class="v-next" type="button">다음 영상<i class="ph ph-arrow-right" aria-hidden="true"></i></button>
      </div>
      <button class="v-close" type="button" aria-label="닫기"><i class="ph ph-x" aria-hidden="true"></i></button>
    </dialog>"""


def body() -> str:
    videos = DATA["videos"]
    by_id = {v["id"]: v for v in videos}
    out = [hero([by_id[i] for i in DATA["hero"]])]
    for g in DATA["groups"]:
        cards = [v for v in videos if v["group"] == g["id"]]
        lead = f'<p class="v-group-lead">{escape(g["lead"])}</p>' if g.get("lead") else ""
        out.append(f"""    <section class="v-group" aria-labelledby="g-{g['id']}">
      <div class="v-group-head">
        <div><h2 id="g-{g['id']}">{escape(g['title'])}</h2>{lead}</div>
        <div class="v-rail-ctrl" hidden><button type="button" class="v-arrow" data-go="-1" aria-label="{escape(g['title'])}: 왼쪽으로"><i class="ph ph-caret-left" aria-hidden="true"></i></button><button type="button" class="v-arrow" data-go="1" aria-label="{escape(g['title'])}: 오른쪽으로"><i class="ph ph-caret-right" aria-hidden="true"></i></button></div>
      </div>
      <ul class="v-rail">
""" + "\n".join(card(v) for v in cards) + "\n      </ul>\n    </section>")
    out += [view(v) for v in videos]
    return "\n".join(out)


def main() -> int:
    old = PAGE.read_text(encoding="utf-8")
    new = MAIN.sub(lambda _: f"<!-- videos -->\n{body()}\n    <!-- /videos -->", old)
    if "--check" in sys.argv:
        if old != new:
            print("site/videos.html 이 videos.json 과 다릅니다. python3 scripts/build_videos.py 를 실행하세요.")
            return 1
        return 0
    PAGE.write_text(new, encoding="utf-8")
    print(f"영상 {len(DATA['videos'])}개")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
