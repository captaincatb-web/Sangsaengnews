"""회사별 2025 사업보고서에서 고객 집중도 근거 문장(10% 이상 고객 주석, 주요 매출처, 매출처별 비율)을 뽑아 사람이 판독하도록 출력한다."""
import re, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
import dart_lib as L

PATS = [r"10\s*%\s*이상[^.]{0,80}(고객|매출)", r"주요\s*매출처", r"매출처별", r"주요\s*고객", r"주요\s*거래처"]

def snippets(text, width=420, limit=6):
    seen, out = set(), []
    for p in PATS:
        for m in re.finditer(p, text):
            k = m.start() // 600
            if k in seen:
                continue
            seen.add(k)
            out.append(text[max(0, m.start() - 60): m.start() + width])
            if len(out) >= limit:
                return out
    return out

if __name__ == "__main__":
    for t in sys.argv[1:]:
        rc, title, text = L.report(t)
        print(f"##### {L.listed_names()[t]['name']} {t} {rc} {title}")
        for s in snippets(text):
            print("  ::", s)
