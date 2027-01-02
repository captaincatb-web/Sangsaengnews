"""build_lookup.py 규칙 테스트(네트워크 없음). 회사·사람 이름은 모두 지어낸 예시다."""
import io
import zipfile
from datetime import datetime

import build_lookup as b


def acc(nm, fs="OFS", cur="KRW", **v):
    return dict({"corp_code": "1", "sj_div": "IS", "account_nm": nm, "fs_div": fs, "currency": cur}, **{k: f"{x * 10**6:,}" for k, x in v.items()})


def test_reports():
    assert b.reports(datetime(2026, 12, 31))[0] == (2026, "11013", 1)
    assert b.reports(datetime(2027, 3, 1))[-1] == (2025, "11011", 4)


def test_finance():
    o = {}
    b.finance([acc("매출액", thstrm_amount=130, frmtrm_amount=90)], 2026, 1, o)
    b.finance([acc("매출액", thstrm_amount=100, frmtrm_amount=70)], 2025, 1, o)
    b.finance([acc("매출액", thstrm_amount=110, thstrm_add_amount=300, frmtrm_amount=80, frmtrm_add_amount=240)], 2025, 3, o)
    b.finance([acc("매출액", thstrm_amount=420, frmtrm_amount=330, bfefrmtrm_amount=250), acc("영업이익", thstrm_amount=-5, frmtrm_amount=3)], 2025, 4, o)
    b.finance([acc("매출액", cur="USD", thstrm_amount=9)], 2026, 2, o)
    t = b.table(o["1"]["OFS"], [[2024, 1], [2024, 4], [2025, 1], [2025, 4], [2026, 1], [2026, 2], [2023, 0], [2025, 0]])
    # 2025년 1분기는 그해 보고서 값(100)이 다음 해 비교 값(90)보다 먼저다
    assert t[0] == [70, 90, 100, 120, 130, None, 250, 420], t[0]
    assert t[1] == [None, None, None, None, None, None, None, -5], t[1]
    assert b.table({}, [[2026, 1]]) is None


def test_short_term():
    """6개월마다 결산하는 회사: 6개월 값은 연간 칸에 넣지 않고, 3개월 값은 실제 날짜의 분기에 넣는다."""
    d = lambda **k: {f"{f}_dt": v for f, v in k.items()}
    full = dict(acc("매출액", thstrm_amount=12, frmtrm_amount=11, bfefrmtrm_amount=10), **d(thstrm="2025.04.01 ~ 2025.09.30", frmtrm="2024.10.01 ~ 2025.03.31", bfefrmtrm="2024.04.01 ~ 2024.09.30"))
    half = dict(acc("매출액", thstrm_amount=7, thstrm_add_amount=7, frmtrm_amount=6), **d(thstrm="2025.10.01 ~ 2025.12.31", frmtrm="2025.04.01 ~ 2025.06.30"))
    s, o = {}, {}
    b.terms([full], 4, s), b.terms([half], 2, s)
    assert s == {"1": 6}
    b.finance([full], 2025, 4, o, s), b.finance([half], 2025, 2, o, s)
    assert b.table(o["1"]["OFS"], [[2024, 2], [2025, 2], [2025, 4], [2024, 0], [2025, 0]])[0] == [None, 6, 7, None, None]
    # 보통 회사는 그대로다. 3분기 보고서의 기간이 누적으로 적혀 있어도 전기가 1년 전이면 짧은 결산이 아니다
    s = {}
    b.terms([dict(acc("매출액"), **d(thstrm="2026.01.01 ~ 2026.09.30", frmtrm="2025.01.01 ~ 2025.09.30"))], 3, s)
    b.terms([dict(acc("매출액"), **d(thstrm="2025.01.01 ~ 2025.12.31", frmtrm="2024.01.01 ~ 2024.12.31", bfefrmtrm="2023.01.01 ~ 2023.12.31"))], 4, s)
    assert s == {}
    # 결산월을 12월에서 3월로 한 번 바꾼 회사: 1~12월 값만 연간으로 쓴다
    chg, s, o = dict(acc("매출액", thstrm_amount=3, frmtrm_amount=40, bfefrmtrm_amount=30), **d(thstrm="2026.01.01 ~ 2026.03.31", frmtrm="2025.01.01 ~ 2025.12.31", bfefrmtrm="2024.01.01 ~ 2024.12.31")), {}, {}
    b.terms([chg], 4, s), b.finance([chg], 2025, 4, o, s)
    assert s == {"1": 0} and b.table(o["1"]["OFS"], [[2026, 1], [2024, 0], [2025, 0]])[0] == [3, 30, 40]


def audit_xml(name, sale, op):
    cell = lambda v: f"<TD>{v}</TD>"
    row = lambda nm, v: f"<TR>{cell(nm)}{''.join(map(cell, v))}</TR>"
    return f"<DOCUMENT-NAME>{name}</DOCUMENT-NAME><P>(단위 : 원)</P><TABLE><TR><TH>과목</TH><TH>제3(당)기</TH><TH>제2(전)기</TH></TR>{row('매출액', sale)}{row('영업손실', op)}</TABLE>"


def zipped(**f):
    o = io.BytesIO()
    with zipfile.ZipFile(o, "w") as z:
        for k, v in f.items():
            z.writestr(f"x{k}.xml", v)
    return o.getvalue()


def test_annual():
    """사업보고서 원문: 당기·전기는 첨부 감사보고서, 전전기는 본문에서 당기·전기가 같은 표의 셋째 칸만"""
    body = lambda prev: f"<P>(단위 : 천원)</P><TABLE><TR><TD>매출액</TD><TD>5,000,000</TD><TD>{prev}</TD><TD>3,000,000</TD></TR><TR><TD>영업이익(손실)</TD><TD>(700,000)</TD><TD>(600,000)</TD><TD>50,000</TD></TR></TABLE>" + " " * 3000
    won = ["5,000,000,000", "4,000,000,000"], ["700,000,000", "600,000,000"]
    got = b.annual(zipped(_=body("4,000,000"), _00760=audit_xml("감사보고서", *won), _00761=audit_xml("연결감사보고서", ["6,000,000,000", "4,500,000,000"], won[1])))
    assert got == {"OFS": {0: [5000, -700], -1: [4000, -600], -2: [3000, 50]}, "CFS": {0: [6000, -700], -1: [4500, -600]}}, got
    assert -2 not in b.annual(zipped(_=body("4,100,000"), _00760=audit_xml("감사보고서", *won)))["OFS"]   # 전기가 다르면 쓰지 않는다
    gap = body("4,000,000").replace("3,000,000", "1,000,000").replace("50,000</TD></TR></TABLE>", "(100,000)</TD></TR></TABLE>")
    assert -2 not in b.annual(zipped(_=gap, _00760=audit_xml("감사보고서", *won)))["OFS"]   # 셋째 칸이 증감액인 표
    two = body("4,000,000") + body("4,000,000").replace("50,000</TD>", "70,000</TD>")   # 표마다 전전기 영업이익이 다르면 그 값만 비운다
    assert b.annual(zipped(_=two, _00760=audit_xml("감사보고서", *won)))["OFS"][-2] == [3000, None]
    assert b.annual(zipped(_=body("4,000,000"))) == {}   # 감사보고서도 재무제표 항목도 없으면 비운다
    part = lambda t, *v: f"<TITLE>{t}</TITLE>" + audit_xml("사업보고서", *v)  # noqa: E731
    got = b.annual(zipped(_=part("1. 요약재무정보", ["9", "9"], ["9", "9"]) + part("2. 연결재무제표", ["6,000,000,000", "4,500,000,000"], won[1]) + part("4. 재무제표", *won) + "<TITLE>5. 재무제표 주석</TITLE>"))
    assert got == {"OFS": {0: [5000, -700], -1: [4000, -600]}, "CFS": {0: [6000, -700], -1: [4500, -600]}}, got


def test_from_documents():
    """값이 없는 회사만 원문에서 채우고, 읽은 보고서는 다시 받지 않으며, 분기 보고서가 새로 나와도 값을 지우지 않는다"""
    per, calls = [[2025, 1], [2023, 0], [2024, 0], [2025, 0]], []
    mk = lambda c, f=None, *x: ["가", "가", "N", "", "", f or [None, None], None, c, "12", "r", "", "", *x]
    uni = {"1": ["", "", "", "", {(2025, 12): "A1"}], "2": ["", "", "", "", {(2025, 9): "B1", (2026, 3): "B2"}], "3": ["", "", "", "", {(2025, 12): "C1"}], "4": ["", "", "", "", {(2026, 3): "D1"}]}
    keep_doc, keep_ann = b.document, b.annual
    b.document, b.annual = lambda r: calls.append(r) or b"PK", lambda raw: {"OFS": {0: [9, 1], -1: [8, 1]}}
    try:
        rows = [mk("1"), mk("2"), mk("3", [[[1, None, None, None]] * 2, None]), mk("4")]
        b.from_documents(rows, uni, {}, per, type("P", (), {"map": staticmethod(map)}))
        assert calls == ["A1", "D1"] and rows[0][5] == [[[None, None, 8, 9], [None, None, 1, 1]], None] and rows[0][12:] == [0, "A1"]
        assert rows[3][5][0][0] == [None, None, 8, 9]   # 3월 결산: 2026년 3월에 끝난 해는 2025년
        again = [mk("1")]
        b.from_documents(again, uni, {"1": rows[0]}, per, type("P", (), {"map": staticmethod(map)}))
        assert calls == ["A1", "D1"] and again[0][5] == rows[0][5] and again[0][12:] == [0, "A1"]
    finally:
        b.document, b.annual = keep_doc, keep_ann


def test_holder():
    row = lambda nm, rel, p, kind="보통주": {"nm": nm, "relate": rel, "stock_knd": kind, "trmend_posesn_stock_qota_rt": p}
    f = lambda *r: b.holder({"list": list(r)}, {b.norm("가나테크")})
    assert f(row("㈜다라", "최대주주 본인", "40.79"), row("홍길동", "임원", "50")) == ["㈜다라", 40.79]
    assert f(row("홍길동", "본인", "30.1")) == ["개인", 30.1]
    assert f(row("가나테크", "최대주주", "12")) == ["가나테크", 12.0]
    assert f(row("John Doe", "본인", "12")) == ["?", 12.0]      # 회사인지 모르면 이름을 드러내지 않는다
    assert f(row("㈜다라", "본인", "43", "우선주"), row("㈜다라", "본인", "40")) == ["㈜다라", 40.0]
    assert f(row("㈜다라", "모회사", "52.8"), row("홍길동", "최대주주의 특수관계인", "60")) == ["㈜다라", 52.8]
    assert f(row("㈜다라", "계열회사", "60"), row("홍길동", "대표이사", "9")) == ["㈜다라", 60.0]
    assert f(row("-", "-", "-")) is None and f(row("㈜다라", "본인", "0.00")) is None
    assert f(row("계", "", "55")) is None and f(row("㈜다라", "본인", "-")) is None


for n, t in list(globals().items()):
    if n.startswith("test_"):
        t()
assert [b.biz_no(v) for v in ("123-45-67890", "", None, "000-00-00000", "12345")] == ["1234567890", "", "", "", ""]
print("lookup 규칙 테스트 통과")
