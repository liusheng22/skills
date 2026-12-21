"""Embed shared annual statistics in every standalone report template."""
import argparse
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser()
parser.add_argument("--check", action="store_true")
args = parser.parse_args()
for path in sorted((ROOT / "assets/templates").glob("*.html")):
    name = path.stem
    before = page = path.read_text(encoding="utf-8")
    for ext in ("js", "css"):
        start, end = f"/* WXKIT_INSIGHTS_{ext.upper()}_START */", f"/* WXKIT_INSIGHTS_{ext.upper()}_END */"
        assert page.count(start) == page.count(end) == 1, name
        content = (ROOT / "assets/report" / ("insights." + ext)).read_text(encoding="utf-8")
        left, tail = page.split(start)
        _, right = tail.split(end)
        page = left + start + "\n" + content + end + right
    if args.check:
        assert page == before, f"Rebuild annual template: {name}"
    else:
        path.write_text(page, encoding="utf-8")
print("Annual template shared assets are synchronized.")
