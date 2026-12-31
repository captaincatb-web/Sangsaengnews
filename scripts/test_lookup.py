"""build_lookup.py 규칙 테스트(네트워크 없음). 회사·사람 이름은 모두 지어낸 예시다."""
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
