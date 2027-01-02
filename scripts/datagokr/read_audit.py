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
OP = re.compile(r"^(계속)?영업(순)?(이익|손실|손익)(\((영업)?(순)?(손실|이익|손익)\))?$|^(계속)?영업\(손실\)이익$")
UNSURE = re.compile(r"영업(순)?손실\(|영업\(손실\)이익")  # '영업손실(이익)'처럼 양수가 적자일 수 있는 이름
GROSS = re.compile(r"^매출총(이익|손실|손익)(\((손실|이익|손익)\))?$")
COST = re.compile(r"^(판매비와?(일반)?관리비|판매비및(일반)?관리비|판매관리비|영업비용|매출원가|영업원가)(합계|계)?$")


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


def proved(lab: str, v, sale, gross, costs: dict):
    """영업이익의 부호를 표 안의 계산(매출총이익 - 판매비와관리비, 영업수익 - 영업비용)으로 확인한다.
    계산이 맞으면 그 부호를 쓰고, 계산할 수 없으면 이름 그대로 읽되 뜻이 갈리는 이름이면 비운다."""
    v = signed(lab, v)
    if not v:
        return v
    out = []
    sg = next((c for k, c in costs.items() if k.startswith("판매")), None)
    for k, x in enumerate(v):
        sign = None
        for base, cost in ((gross, sg), (sale, costs.get("영업비용")), (sale, sg)):
            if x and base and cost and base[k] is not None and cost[k] is not None:
                d = base[k] - abs(cost[k])
                if d and abs(abs(d) - abs(x)) <= max(2, abs(x) * 1e-6):
                    sign = 1 if d > 0 else -1
                    break
        out.append(x if not x else abs(x) * sign if sign else None if UNSURE.search(lab) else x)
    return tuple(out)


def sold(v, gross, costs: dict, op):
    """매출이 음수면 표 안의 계산(매출 - 원가 = 매출총이익, 영업수익 - 영업비용 = 영업이익)이 맞을 때만 쓴다."""
    if not v:
        return v
    def fine(k, x):
        if x is None or x >= 0:
            return True
        tests = ((costs.get("매출원가") or costs.get("영업원가"), gross), (costs.get("영업비용"), op))
        return any(c and r and c[k] is not None and r[k] is not None and min(abs(x - c[k] - r[k]), abs(x - abs(c[k]) - r[k])) <= 2 for c, r in tests)
    return tuple(x if fine(k, x) else None for k, x in enumerate(v))


def read(doc: str):
    """→ {"sale": (당기, 전기), "op": (당기, 전기)} 백만 원. 못 읽으면 None"""
    for unit, rows, names in statements(doc):
        sale = op = gross = None
        costs = {}
        for r in rows:
            lab = label(r[0][1])
            if sale is None and op is None and SALE.match(lab):
                sale = pair(r, names)
            elif op is None and OP.match(lab):
                op = proved(lab, pair(r, names), sale, gross, costs)
            elif op is None and gross is None and GROSS.match(lab):
                gross = signed(lab.replace("매출총", "영업"), pair(r, names))
            elif op is None and COST.match(lab) and not costs.get(re.sub(r"(합계|계)$", "", lab)):
                costs[re.sub(r"(합계|계)$", "", lab)] = pair(r, names)
        sale = sold(sale, gross, costs, op)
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
