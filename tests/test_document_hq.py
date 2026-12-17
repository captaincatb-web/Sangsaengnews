"""원문의 본사 주소 읽기: DART 기업개황(등기상 본점)과 원문 본사가 다를 때 원문을 쓰기 위한 파서."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from dart_documents import _site_key, document_hq, shorten_address  # noqa: E402

PURITEC = ("(1) 지배기업의 개요 지배기업은 1987년 12월에 설립되어 첨단분야의 청정소재를 제조 판매하고 있으며, "
           "지배기업의 본사는 경기도 평택시 산단로 63-16 송탄산업단지내에 입주해 있고,공장은 경상북도 구미시 3공단 3로 128번지에 "
           "위치하고 있습니다. 또한 지배기업은 2000년 7월 1일 회사의 상호를 동양청정소재㈜에서 ㈜퓨리텍으로 변경하였으며")


def test_puritec_audit_note_hq():
    hq = document_hq(PURITEC)
    assert hq == "경기도 평택시 산단로 63-16 송탄산업단지"
    assert _site_key(shorten_address(hq)) != _site_key(shorten_address("서울특별시 강남구 일원동 624-3"))


def test_common_forms():
    assert document_hq("당사의 본사는 경기도 화성시 동탄산단4길 9-29에 위치하고 있습니다.") == "경기도 화성시 동탄산단4길 9-29"
    assert document_hq("회사의 본점 소재지는 충청남도 천안시 서북구 직산읍 4산단5길 41이며") == "충청남도 천안시 서북구 직산읍 4산단5길 41"


def test_not_own_or_missing():
    assert document_hq("최대주주의 본사는 서울특별시 강남구에 있습니다.") == ""  # 회사 자신이 아닌 본사
    assert document_hq("공장은 경상북도 구미시 3공단 3로 128번지에 위치하고 있습니다.") == ""  # 본사 문장 없음
    assert document_hq("") == ""


def test_hq_after_comma_actual_puritec_text():
    from dart_documents import document_hq
    t = ("1. 회사의 개요 당사는 1987년 12월에 설립되어 첨단분야의 청정소재를 제조 판매하고 있으며, "
         "본사는 경기도 평택시 산단로 63-16 송탄산업단지내에 입주해 있고, 공장은 경상북도 구미시에 있습니다.")
    assert document_hq(t) == "경기도 평택시 산단로 63-16 송탄산업단지"


def test_cover_hq():
    from dart_documents import cover_hq
    t = "주식회사 퓨리텍 대표이사 조윤제 본점 소재지 : (도로명주소) 경기도 평택시 산단로 63-16(모곡동 437)송탄산업단지 (전 화)"
    assert cover_hq(t) == "경기도 평택시 산단로 63-16"
    assert cover_hq("본점 소재지 없음") == ""
