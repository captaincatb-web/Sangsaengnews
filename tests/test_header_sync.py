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
