"""공정거래위원회 '공시대상기업집단 계열회사 현황'(별첨5 xlsx) → scripts/data/corp-ftc.json (명단에 있는 회사만)

- 회사는 이름이 아니라 법인등록번호로 맞춘다. 법인등록번호는 기업 프로필(profiles.js, DART 기업개황) 값이며 출력에는 남기지 않는다.
- 상호출자제한기업집단(순위 LIMIT 이내) 소속은 대기업, 그 밖의 공시대상기업집단 소속은 중소기업이 될 수 없으므로 중견으로 본다.
사용(매년 5월 지정 발표 뒤): python scripts/import_ftc_groups.py <별첨 zip 또는 별첨5 xlsx> --year 2026 --limit 47
"""
import argparse
import io
import json
import re
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts" / "datagokr"))
OUT = ROOT / "scripts" / "data" / "corp-ftc.json"


def affiliates(blob: bytes) -> dict:
    """{법인등록번호: (순위, 기업집단명)}. 열 제목으로 위치를 찾는다."""
    import openpyxl
    for ws in openpyxl.load_workbook(io.BytesIO(blob), read_only=True, data_only=True):
        head, out = None, {}
        for r in ws.iter_rows(values_only=True):
            if head is None:
                if "법인등록번호" in r and "기업집단명" in r:
                    head = {str(v).replace("\n", ""): i for i, v in enumerate(r) if v}
                continue
            no = re.sub(r"\D", "", str(r[head["법인등록번호"]] or "").split(".")[0])
            if no:
                out[no.zfill(13)] = (int(r[head["순위"]]), str(r[head["기업집단명"]]).strip())
        if out:
            return out
    return {}


def main() -> int:
    from collect_fsc_fin import load_profiles
    ap = argparse.ArgumentParser()
    ap.add_argument("file")
    ap.add_argument("--year", type=int, required=True)
    ap.add_argument("--limit", type=int, required=True, help="상호출자제한기업집단 수(순위)")
    a = ap.parse_args()
    raw = Path(a.file).read_bytes()
    aff = {}
    if a.file.lower().endswith(".zip"):
        with zipfile.ZipFile(io.BytesIO(raw)) as z:
            for i in z.infolist():
                if i.filename.lower().endswith(".xlsx"):
                    aff = aff or affiliates(z.read(i))
    else:
        aff = affiliates(raw)
    if len(aff) < 3000:
        print(f"중단: 계열회사 {len(aff)}곳만 읽혔다(형식 확인 필요)")
        return 1
    roster = json.loads((ROOT / "site/data/biz-roster.json").read_text(encoding="utf-8"))
    quarters = json.loads((ROOT / "site/data/biz-quarters.json").read_text(encoding="utf-8"))["rows"]
    prof, rows = load_profiles(), {}
    for e in (e for g in roster["groups"] for i in g["items"] for e in i["dom"]):
        code = e.get("cc") or (quarters.get(e["n"]) or {}).get("c")
        hit = aff.get(re.sub(r"\D", "", (prof.get(code) or {}).get("jurir_no") or ""))
        if hit:
            rows[e["n"]] = {"size": "대기업" if hit[0] <= a.limit else "중견", "group": hit[1], "rank": hit[0]}
    OUT.write_text(json.dumps({"year": a.year, "limit": a.limit, "source": f"공정거래위원회 {a.year}년 공시대상기업집단 지정 결과(별첨5 계열회사 현황)",
                               "url": "https://www.ftc.go.kr/www/selectBbsNttView.do?bordCd=3&key=12&nttSn=47410", "rows": dict(sorted(rows.items()))},
                              ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"계열회사 {len(aff)}곳 중 명단 {len(rows)}곳")
    return 0


if __name__ == "__main__":
    sys.exit(main())
