"""기업 규모(DART '중소기업 등 해당 여부') 원문 읽기 규칙 확인. 사용: python scripts/test_biz_size.py"""
from build_biz_size import parse_size, supplement


def doc(sml, mid):
    cell = '<TU ALIGN="CENTER" AUNIT="{}" AUNITVALUE="{}" HEIGHT="23">x</TU>'
    return "".join(cell.format(k, v) for k, v in (("SML_YN", sml), ("VEN_YN", "Y"), ("MID_YN", mid)) if v)


assert parse_size(doc("Y", "N")) == "중소"
assert parse_size(doc("N", "Y")) == "중견"
assert parse_size(doc("N", "N")) == "대기업"
assert parse_size(doc("Y", "Y")) is None      # 서로 어긋난 공시는 판단하지 않는다
assert parse_size(doc("N", None)) is None     # 한 항목이 없으면 대기업으로 보지 않는다
assert parse_size("중소기업은행 차입금") is None
assert parse_size('<TU AUNITVALUE="Y" AUNIT="SML_YN">해당</TU><TU AUNITVALUE="N" AUNIT="MID_YN">미해당</TU>') == "중소"
from build_biz_size_audit import stated_sme
for ok in ("(14) 당사는 중소기업기본법에 의한 중소기업으로서 특례를 적용", "회사는 중소기업기본법 상의 중소기업에 해당하며, 다음", "회사는 중소기업법에 의한 중소기업으로서 일반기업회계기준", "당사는 중소기업기본법상 중소기업에 해당하여"):
    assert stated_sme(ok), ok
for no in ("관계기업이 중소기업 회계처리 특례를 적용하거나", "회사는 일반기업회계기준 제31장 중소기업 회계처리 특례에 따라", "중소기업은행 차입금", "비상장대기업으로서 '중소기업에 대한 적용'",
           "당사는 전기까지 중소기업기본법상 중소기업에 해당하여 적용하였으나, 당기부터 중소기업에 해당하지 않게 됨", "당사는 중소기업기본법에 의한 중소기업으로서 적용했으나 당기부터 중소기업의 범위에서 제외되어"):
    assert stated_sme(no) is None, no
F, S = {"가": {"size": "대기업", "group": "G"}}, {"1": {"sme": "Y", "at": "20260101"}, "2": {"sme": "N"}, "3": {"sme": ""}}
assert supplement("가", "1", F, S)["size"] == "대기업"   # 기업집단 계열회사가 먼저
assert supplement("나", "1", F, S) == {"size": "중소", "src": "금융위", "at": "20260101"}
assert supplement("나", "2", F, S) is None and supplement("나", "3", F, S) is None and supplement("나", None, F, S) is None
A = {"2": {"size": "중소", "rcp": "2", "rpt": "감사보고서"}}
assert supplement("나", "2", F, S, A)["src"] == "감사보고서" and supplement("가", "2", F, S, A)["size"] == "대기업"
assert supplement("나", "1", F, S, today="2026-12-29")["src"] == "금융위" and supplement("나", "1", F, S, today="2028-01-02") is None
N = {"나": {"until": "2027-01-01"}}
assert supplement("나", "3", F, S, A, N, "2026-12-29")["src"] == "이노비즈"
assert supplement("나", "3", F, S, A, N, "2027-02-01")["size"] == "중소" and supplement("나", "3", F, S, A, N, "2027-08-01") is None   # 끝난 뒤 180일까지만
assert supplement("나", "3", F, S, A, {"나": {"until": "2027-01-01", "src": "메인비즈"}}, "2026-12-29")["src"] == "메인비즈"
G = {"나": {"parent": "P Corp.", "rcp": "20260401000001", "rpt": "감사보고서"}}
assert supplement("나", "3", F, S, A, {}, "2026-12-30", {}, G)["size"] == "외국계" and supplement("나", "3", F, S, A, N, "2026-12-30", {}, G)["size"] == "중소"   # 규모 자료가 먼저
assert supplement("나", "3", F, S, A, {}, "2030-01-02", {}, G) is None
assert supplement("나", "1", F, S, {"1": {"outed": "제외"}}, N, "2026-12-29") is None
M = {"나": {"until": "2027-03-31"}, "가": {"until": "2027-03-31"}}
assert supplement("나", "2", F, S, A, N, "2026-12-30", M)["size"] == "중견"   # 확인서가 감사보고서·이노비즈보다 먼저
assert supplement("가", "2", F, S, A, N, "2026-12-30", M)["src"] == "공정위"
assert supplement("나", "2", F, S, A, N, "2027-08-01", M)["size"] == "중견" and supplement("나", "2", F, S, A, N, "2027-10-01", M)["size"] == "중소"
H = {"나": {"size": "중소", "at": "2026-12-30"}}
assert supplement("나", "3", F, S, A, {}, "2026-12-30", {}, G, H)["src"] == "운영자 확인"
assert supplement("나", "3", F, S, A, {}, "2026-12-30", M, G, H)["size"] == "중견"   # 공식 자료가 먼저
import import_mme
assert import_mme.match([("기업명", "사업자번호", "발급연도", "발급번호", "유효기간시작", "유효기간종료"), ("나", "123-45-67890", "2026", "1", "2026-04-01", "2027-03-31"),
                         ("다", "999-99-99999", "2020", "2", "2020-04-01", "2021-03-31")], {"나": "123-45-67890", "다": "999-99-99999"}, "2026-12-30") == {"나": "2027-03-31"}
T = [("사업자번호", "유효기간시작", "유효기간종료"), ("123-45-67890", "2025-08-01", "2026-07-31")]
assert import_mme.match(T, {"나": "123-45-67890"}, "2026-12-30") and not import_mme.match(T, {"나": "123-45-67890"}, "2027-03-01")
from import_innobiz import match
assert match([["업체명", "사업자번호", "확인서유효기간종료일"], ["나", "123-45-67890", "2027-01-01"], ["나", "1234567890", "2025-01-01"]], {"나": "123-45-67890", "다": "999-99-99999"}) == {"나": "2027-01-01"}
assert match([["사업자명", "사업자등록번호", "인증만료일"], ["나", "123-45-67890", "2027-06-29"]], {"나": "123-45-67890"}) == {"나": "2027-06-29"}
print("PASS: 기업 규모 읽기 규칙")

from build_biz_regno import clean  # noqa: E402

assert clean("1248100998") == clean("124-81-00998") == "124-81-00998"
assert clean("1248100999") is None   # 검증숫자 불일치
assert clean("") is None and clean("0000000000") is None and clean("12481") is None
print("PASS: 사업자등록번호 검증 규칙")
