"""감사보고서 원문(XML)에서 매출액·영업이익의 당기·전기 값을 읽는다.

- 손익계산서 표의 행 이름과 칸 번호(ACODE·ADELIM: 1·2 당기, 3·4 전기)로 읽는다. 번호가 없으면 숫자 칸이 정확히 둘일 때만 읽는다.
- 단위·부호·연도가 분명하지 않으면 값을 만들지 않고 비운다.
"""
from __future__ import annotations

import html
import re

CELL = re.compile(r"<(T[EDHU])\b([^>]*)>(.*?)</\1>", re.S)
TAG = re.compile(r"<[^>]+>")
UNIT = {"원": 1, "천원": 1e3, "백만원": 1e6, "억원": 1e8}
SALE = re.compile(r"^(매출액?|영업수익|수익\(매출액?\)|매출액?\(영업수익\)|영업수익\(매출액?\)|매출및영업수익|순매출액?|총매출액|수익)(합계|계)?$")
OP = re.compile(r"^(계속)?영업(순)?(이익|손실|손익)(\((순)?(손실|이익|손익)\))?$")


def text(x: str) -> str:
    return re.sub(r"\s+", " ", html.unescape(TAG.sub(" ", x))).strip()


def label(x: str) -> str:
    x = re.sub(r"\s", "", x).replace("（", "(").replace("）", ")")
    x = re.sub(r"\((주석|주)[^)]*\)|주석[\d,.\s]*$", "", x)
    x = re.sub(r"^[\dⅠ-Ⅿⅰ-ⅿIVXivx.ㆍ·\-()\s]+(?=[가-힣])", "", x)
    return x.replace("[", "(").replace("]", ")").rstrip(":.")


def number(x: str):
    x = re.sub(r"[\s,원₩\\]", "", x)
    m = re.fullmatch(r"([(△▲\-−–]*)(\d+(?:\.\d+)?)\)?", x)
    if not m:
        return None
    return -float(m[2]) if m[1] else float(m[2])


def unit_of(before: str):
    m = re.findall(r"단위\s*[:：]?\s*(?:금액\s*)?[(]?\s*(?:한국)?\s*(백만\s*원|천\s*원|억\s*원|원)", text(before))
    return UNIT[re.sub(r"\s", "", m[-1])] if m else None


def pair(cells: list, names: int):
    """행의 숫자 칸 → (당기, 전기). 어느 칸이 당기인지 확실하지 않으면 None"""
    coded = {}
    for attr, t in cells:
        m = re.search(r'ADELIM="(\d+)"', attr)
        n = number(t)
        if m and n is not None and m[1] in "1234":
            coded.setdefault("cur" if m[1] in "12" else "pre", []).append(n)
    if coded and all(len(v) == 1 for v in coded.values()) and re.search(r'ACODE="1\d{13}"', cells[0][0]):
        return coded.get("cur", [None])[0], coded.get("pre", [None])[0]
    # 주석 번호 칸(5,25 · 28,35,36)은 숫자가 아니다
    body = [t for _, t in cells[1:] if not re.fullmatch(r"(주석?)?\s*\d{1,2}(\s*[,.]\s*\d{1,2})*\s*,?", t) or t.strip() == "0"]
    big = [n for t in body if (n := number(t)) is not None and ("," in t or n == 0 or abs(n) >= 1000)]
    dash = [t for t in body if re.fullmatch(r"[-−–]", t.strip())]
    if len(big) == 2 and not dash and names >= 2:
        return big[0], big[1]
    return None


def statements(doc: str):
    """손익계산서(포괄손익계산서) 표들: (단위, 행 목록, 기수 표시 수)"""
    for m in re.finditer(r"<TABLE\b.*?</TABLE>", doc, re.S):
        tab = m[0]
        flat = re.sub(r"\s", "", text(tab))
        if not re.search(r"영업(순)?(이익|손실|손익)", flat) or not re.search(r"매출|영업수익|수익", flat):
            continue
        rows = [[(a, text(b)) for _, a, b in CELL.findall(r)] for r in re.findall(r"<TR\b.*?</TR>", tab, re.S)]
        rows = [r for r in rows if r]
        head = re.sub(r"\s", "", " ".join(t for r in rows[:3] for _, t in r))
        yield unit_of(doc[max(0, m.start() - 3000):m.start()]), rows, len(re.findall(r"당\)?기|전\)?기|제\d+", head))


def signed(lab: str, v):
    """'영업손실' 행은 손실을 양수로 적는다. 괄호가 섞여 있으면 뜻이 갈려 비운다"""
    if not v or not re.fullmatch(r"(계속)?영업(순)?손실", lab):
        return v
    s = {x > 0 for x in v if x}
    return tuple(None if x is None else -abs(x) for x in v) if len(s) < 2 else (None, None)


def read(doc: str):
    """→ {"sale": (당기, 전기), "op": (당기, 전기)} 백만 원. 못 읽으면 None"""
    for unit, rows, names in statements(doc):
        sale = op = None
        for r in rows:
            lab = label(r[0][1])
            if sale is None and op is None and SALE.match(lab):
                sale = pair(r, names)
            elif op is None and OP.match(lab):
                op = signed(lab, pair(r, names))
        if op is None or unit is None:
            continue
        f = lambda v: tuple(None if x is None else round(x * unit / 1e6, 1 if abs(x * unit) < 1e8 else None) for x in (v or (None, None)))  # noqa: E731
        return {"sale": f(sale), "op": f(op)}
    return None


def consolidated(doc: str) -> bool:
    m = re.search(r"<DOCUMENT-NAME[^>]*>(.*?)</DOCUMENT-NAME>", doc, re.S)
    return bool(m and "연결" in text(m[1]))


def year_end(title: str):
    m = re.search(r"\((\d{4})\.(\d{2})\)", title)
    return (int(m[1]), int(m[2])) if m else None
