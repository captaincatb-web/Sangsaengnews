"""퓨리텍 감사보고서 원문에서 '본사' 문장 위치 확인(키 출력 없음)."""
import os, re, sys
sys.path.insert(0, os.path.dirname(__file__))
import dart_documents as dd
import build_company_profiles as b
orig = dd.audit_overview
def spy(doc):
    t = dd.strip_tags(doc)
    m = re.search(r"1\s*[.)]\s*(?:일반\s*사항|일반적인?\s*사항|(?:회사|당사)의?\s*개요|보고\s*기업|일반\s*정보)", t)
    print("doc len", len(t), "일반사항 at", m.start() if m else None)
    for x in re.finditer(r"본\s*사|본\s*점", t):
        print(" 본사 at", x.start(), "|", t[max(0, x.start()-60): x.start()+90].replace("\n", " "))
        if x.start() > 60000: break
    out = orig(doc); print("hq ->", repr(out.get("hq"))); return out
dd.audit_overview = spy
b.audit_overview = spy
fy, aud, ov = b.audit_financials(os.environ["DART_API_KEY"], "00216805")
print("final hq:", repr(ov.get("hq")))
