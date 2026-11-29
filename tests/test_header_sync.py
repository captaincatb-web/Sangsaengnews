import subprocess, sys, unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


class HeaderSync(unittest.TestCase):
    def test_all_pages_share_home_header_and_footer(self):
        r = subprocess.run([sys.executable, str(ROOT / "scripts/sync_header.py"), "--check"], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)

    def test_pages_without_section_menu_get_local_sidebar(self):
        for page in ("semiconductor-map.html", "search.html", "profile.html"):
            html = (ROOT / "site" / page).read_text(encoding="utf-8")
            self.assertIn('class="local-side"', html, page)


if __name__ == "__main__":
    unittest.main()


class StockReport(unittest.TestCase):
    def test_stock_report_menu_and_claude_code_prompt(self):
        site = ROOT / "site"
        self.assertIn('href="stock-report.html"', (site / "index.html").read_text(encoding="utf-8"))
        js = (site / "stock-report.js").read_text(encoding="utf-8")
        self.assertIn("Claude Code", js)
        self.assertNotIn("Codex", js)
        for role in ("chart-daily", "chart-support", "chart-resist", "chart-trend", "news-dart", "news-ir", "flow-table", "flow-check", "ana-rsi", "ana-ma20"):
            self.assertIn(role, js)
