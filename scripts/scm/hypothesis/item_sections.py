"""품목 추적용: 2025 사업보고서에서 가격변동·생산실적·매출실적·원재료 절을 잘라 출력한다(사람이 판독)."""
import re, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
import dart_lib as L

HEADS = [r"주요\s*제품\s*등의\s*가격\s*변동", r"주요\s*원재료\s*등의\s*가격\s*변동|원재료\s*가격\s*변동", r"생산\s*실적", r"매출\s*실적", r"주요\s*원재료\s*등의\s*현황|주요\s*원재료\s*현황"]

def body(text):
    m = [x for x in re.finditer(r"II\.\s*사업의\s*내용", text)]
    n = [x for x in re.finditer(r"III\.\s*재무에\s*관한\s*사항", text)]
    spans = [(a.start(), b.start()) for a in m for b in n if b.start() > a.start()]
    a, b = max(spans, key=lambda s: s[1] - s[0]) if spans else (0, len(text))
    return text[a:b]

if __name__ == "__main__":
    width = int(sys.argv[1]); keys = sys.argv[2].split("|") if sys.argv[2] != "all" else None
    for t in sys.argv[3:]:
        rc, title, text = L.report(t)
        b = body(text)
        print(f"##### {L.listed_names()[t]['name']} {t} {rc}")
        for h in HEADS:
            if keys and not any(k in h for k in keys):
                continue
            ms = list(re.finditer(h, b))
            if ms:
                m = ms[-1] if len(ms) > 1 else ms[0]
                print(f"  [{h[:12]}] ", b[m.start(): m.start() + width].replace("\n", " "))
