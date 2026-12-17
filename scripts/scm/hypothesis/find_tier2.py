"""1차사 2025 사업보고서의 원재료(매입처) 절에서 상장사 이름을 찾아 2차 후보를 뽑는다."""
import json, re, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
import dart_lib as L

def raw_section(text):
    """'원재료' 절 본문(주요 원재료 현황~생산능력/생산설비 앞)."""
    out = []
    for m in re.finditer(r"(주요\s*원재료|원재료\s*및\s*생산설비|원재료\s*등의\s*현황)", text):
        seg = text[m.start(): m.start() + 4000]
        cut = re.search(r"생산능력|생산설비의\s*현황|생산\s*및\s*설비", seg[50:])
        out.append(seg[: 50 + cut.start()] if cut else seg)
    return max(out, key=len) if out else ""

def main(tickers):
    names = L.listed_names()
    by_name = {v["name"]: t for t, v in names.items() if len(v["name"]) >= 3}
    result = {}
    for t in tickers:
        try:
            rc, title, text = L.report(t)
        except RuntimeError as e:
            print(t, "실패", e); continue
        sec = raw_section(text)
        found = sorted({(n, tt) for n, tt in by_name.items() if tt != t and n in sec})
        result[t] = {"name": names[t]["name"], "receipt": rc, "section_len": len(sec), "listed_in_section": found}
        print(names[t]["name"], t, rc, len(sec), found, flush=True)
    return result

if __name__ == "__main__":
    out = main(sys.argv[2:])
    Path(sys.argv[1]).write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
