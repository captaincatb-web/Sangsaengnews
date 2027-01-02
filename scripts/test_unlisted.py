"""비상장사 연간 자료 만들기 규칙. 실제 회사가 아닌 예시만 쓴다."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent / "datagokr"))
import fill_unlisted  # noqa: E402
from fill_unlisted import apply  # noqa: E402
from read_audit import read, consolidated  # noqa: E402
from build_unlisted import add_extra, biz_of, build, choose, crno_of, doubtful, mil  # noqa: E402

F = lambda no, y, d, at, s, o, cur="KRW": [no, y, d, at, cur, s, o, "0"]  # noqa: E731
A, B = "1101111111111", "1101112222222"


def main():
    assert [mil("0"), mil(""), mil("1500000000"), mil("-12340000")] == [None, None, 1500, -12.3]
    assert choose([F(A, "2025", "120", "20250613", "0", "0"), F(A, "2025", "120", "20251231", "2000000000", "0")]) == (2000, None)
    assert choose([F(A, "2025", "120", "20251231", "2000000000", "1000000"), F(A, "2025", "120", "20251231", "3000000000", "1000000")]) is None
    assert choose([F(A, "2025", "120", "20251231", "5", "5", "USD")]) is None
    assert crno_of([["0" * 13, "", "", "", "", "", "20261231"], [A, "", "", "", "", "", "20240101"], [B, "", "", "", "", "", "20250101"]]) == B
    corp = [[A, "00000001", "가나", "", "12", "E", "20250101", "1234567891"], [B, "00000002", "다라", "", "12", "E", "20250101"]]
    audit = [["00000001", "F001", "가나", "R1", "감사보고서 (2026.03)"], ["00000001", "F002", "가나", "R9", "연결감사보고서 (2026.03)"], ["00000002", "F001", "다라", "R2", "감사보고서 (2025.12)"],
             ["00000003", "F001", "번호없음", "R3", "감사보고서 (2025.12)"], ["00000004", "F001", "정기보고서회사", "R4", "감사보고서 (2025.12)"]]
    fin = [F(A, "2024", "120", "20241231", "1000000000", "-50000000"), F(A, "2024", "999", "20241231", "9", "9")]
    old = [["다라", B, [None, 7, 8, None, 1, 2], 0, "12", "R2", 2025, "", "DARA INC"], ["가나", A, [1, 1, 1, 1, 1, 1], 0, "03", "R0", 2025, "", "OLD"]]
    got = {r[0]: r for r in build(audit, corp, fin, [["", "", "E", "", "", None, None, "00000004", "12", ""]], [2023, 2024, 2025], old, {"00000001": "GANA CO., LTD."})}
    assert set(got) == {"가나", "다라", "번호없음"}
    assert got["가나"] == ["가나", A, [None, 1000, None, None, -50, None], 0, "03", "R1", -2026, "R9", "GANA CO., LTD.", "1234567891"]
    assert got["다라"][2:] == [[None, 7, 8, None, 1, 2], 0, "12", "R2", 2025, "", "DARA INC", ""] and got["번호없음"][1:4] == ["", 0, 0]
    # 보고서가 그대로면, 금융위원회가 더는 주지 않는 2023년 값을 지킨다
    kept = build(audit, corp, fin, [], [2023, 2024, 2025], [["가나", A, [70, 1, None, 7, 1, None], 0, "03", "R1", -2026, "R9"]])
    assert next(r for r in kept if r[0] == "가나")[2] == [70, 1000, None, 7, -50, None]
    C = lambda at, b, no=A: [no, "00000001", "가나", "", "12", "E", at, b]  # noqa: E731
    assert biz_of([C("20250101", "1234567891"), C("20260101", "1234567890"), C("20260101", ""), C("20260101", "2208162517", B)], A) == "1234567891"  # 검증 숫자가 틀린 것·다른 법인 제외
    assert biz_of([C("20250101", "0000000000")], A) == biz_of([C("20250101", "1234567891", "")], "") == ""
    ex = {"years": [2023, 2024, 2025], "rows": [["마바", "1101113333333", [None, None, 5, None, None, -1], 0, "12", "R5", 2025, "", ""], ["다라", B, 0, 0, "12", "R6", 2025, "", ""]]}
    more = add_extra(list(got.values()), ex, [2024, 2025, 2026], [])
    assert [r[2] for r in more if r[0] == "마바"] == [[None, 5, None, None, -1, None]] and sum(r[1] == B for r in more) == 1
    # 감사보고서 원문 읽기: 칸 번호가 있는 표, 없는 표, 손실 부호, 단위, 주석 번호 칸
    td = lambda t, a="": f"<TE {a}>{t}</TE>"  # noqa: E731
    tr = lambda *c: "<TR>" + "".join(c) + "</TR>"  # noqa: E731
    code = lambda n, lab, cur, pre: tr(td(lab, f'ACODE="{n}" ADELIM="0"'), *[td(v, f'ACODE="{n}" ADELIM="{i}"') for i, v in ((1, ""), (2, cur), (3, ""), (4, pre))])  # noqa: E731
    head = tr("<TH>과목</TH>", "<TH>주석</TH>", "<TH>제5(당)기</TH>", "<TH>제4(전)기</TH>")
    doc = "<DOCUMENT-NAME ACODE='1'>감사보고서</DOCUMENT-NAME><P>(단위 : 원)</P><TABLE>" + head + code("12100000010000", "Ⅰ. 매출액(주석 3)", "5,000,000,000", "4,000,000,000") + code("12500000010000", "Ⅴ.영업이익(손실)", "(200,000,000)", "100,000,000") + "</TABLE>"
    assert read(doc) == {"sale": (5000, 4000), "op": (-200, 100)} and not consolidated(doc)
    plain = lambda unit, *r: f"<P>(단위: {unit})</P><TABLE>" + head + "".join(tr(*map(td, x)) for x in r) + "</TABLE>"  # noqa: E731
    assert read(plain("천원", ("매출액", "5,25", "5,000,000", "4,000,000"), ("영업손실", "", "200,000", "100,000"))) == {"sale": (5000, 4000), "op": (-200, -100)}
    assert read(plain("원", ("영업수익", "", "-", "4,000,000,000"), ("영업손실", "", "(200,000,000)", "100,000,000"))) == {"sale": (None, None), "op": (None, None)}
    # 양수가 적자일 수 있는 이름은 매출총이익 - 판관비로 부호를 정하고, 계산할 수 없으면 비운다
    won = ("매출액", "", "5,000,000", "4,000,000")
    assert read(plain("천원", won, ("매출총이익", "", "300,000", "900,000"), ("판매비와관리비", "", "500,000", "800,000"), ("영업손실(이익)", "", "200,000", "(100,000)")))["op"] == (-200, 100)
    assert read(plain("천원", won, ("영업손실(이익)", "", "200,000", "(100,000)"))) == {"sale": (5000, 4000), "op": (None, None)}
    assert read(plain("천원", ("영업수익", "", "5,000,000", "4,000,000"), ("영업비용", "", "5,200,000", "3,900,000"), ("영업손실(이익)", "", "200,000", "(100,000)")))["op"] == (-200, 100)
    # 음수 매출은 계산이 맞을 때만 쓴다
    assert read(plain("천원", ("매출액", "", "(500,000)", "(400,000)"), ("영업비용", "", "100,000", "900,000"), ("영업이익(손실)", "", "(600,000)", "(200,000)")))["sale"] == (-500, None)
    # 분양 취소처럼 매출과 원가가 함께 음수인 표
    assert read(plain("천원", ("매출액", "", "(500,000)", "400,000"), ("매출원가", "", "(300,000)", "100,000"), ("매출총이익", "", "(200,000)", "300,000"), ("영업이익(손실)", "", "(600,000)", "(200,000)")))["sale"] == (-500, 400)
    # 규칙이 바뀌면: 공공데이터와 같은 회사는 그대로, 확인할 수 없거나 다른 회사만 다시 읽는다
    Y = [2023, 2024, 2025]
    row = lambda op, s=100: ["", "", [None, 50, s, None, 5, op], 0, "12", "R", 2025, ""]  # noqa: E731
    fsc = lambda op: {"120": [None, None, 100, None, None, op], "110": 0}  # noqa: E731
    assert [doubtful(row(7), fsc(7), Y), doubtful(row(7), fsc(-7), Y), doubtful(row(7), fsc(None), Y), doubtful(row(7, -1), fsc(7), Y)] == [False, True, True, True]
    r2 = row(7)
    apply(r2, Y, 2025, {"sale": (100, 50), "op": (None, None)}, False, True)
    assert r2[2] == [None, 50, 100, None, None, None]
    assert read("<TABLE>" + head + tr(td("매출액"), td("1,000"), td("2,000")) + tr(td("영업이익"), td("1,000"), td("2,000")) + "</TABLE>") is None  # 단위를 모르면 읽지 않는다
    row = ["다라", B, [1, 1, 1, 1, 1, 1], 0, "12", "R", 0, ""]
    apply(row, [2023, 2024, 2025], 2025, {"sale": (50, 40), "op": (None, 4)}, False)
    assert row[2] == [1, 40, 50, 1, 4, 1]
    apply(row, [2023, 2024, 2025], 2026, {"sale": (60, 50), "op": (6, 5)}, True)  # 2026년 6월 결산: 전기만 2025년
    assert row[3] == [None, None, 50, None, None, 5]
    # 정해 둔 횟수를 넘으면 요청을 보내지 않고 멈춘다
    fill_unlisted.CALLS.update(used=0, max=2)
    assert [fill_unlisted.spend() for _ in range(3)] == [True, True, False] and fill_unlisted.STOP and fill_unlisted.document("R") is None
    print("비상장사 자료 규칙 테스트 통과")


if __name__ == "__main__":
    main()
