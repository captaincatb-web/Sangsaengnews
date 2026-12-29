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
F, S = {"가": {"size": "대기업", "group": "G"}}, {"1": {"sme": "Y", "at": "20260101"}, "2": {"sme": "N"}, "3": {"sme": ""}}
assert supplement("가", "1", F, S)["size"] == "대기업"   # 기업집단 계열회사가 먼저
assert supplement("나", "1", F, S) == {"size": "중소", "src": "금융위", "at": "20260101"}
assert supplement("나", "2", F, S) is None and supplement("나", "3", F, S) is None and supplement("나", None, F, S) is None
print("PASS: 기업 규모 읽기 규칙")

from build_biz_regno import clean  # noqa: E402

assert clean("1248100998") == clean("124-81-00998") == "124-81-00998"
assert clean("1248100999") is None   # 검증숫자 불일치
assert clean("") is None and clean("0000000000") is None and clean("12481") is None
print("PASS: 사업자등록번호 검증 규칙")
