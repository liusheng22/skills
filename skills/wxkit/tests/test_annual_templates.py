import contextlib
import io
import json
import os
from pathlib import Path
import re
import subprocess
import tempfile
import unittest
from unittest.mock import patch

SKILL = Path(__file__).resolve().parents[1]
WORKFLOW = (SKILL / "references/workflows/annual-report.md").read_text(encoding="utf-8")
EXAMPLE = re.findall(r"```python\n(.*?)\n```", WORKFLOW, re.S)[0]
FIXTURE = Path(__file__).parent / "fixtures/annual-report.json"
THEMES = {"cassette-mixtape", "risograph-zine", "editorial-gallery",
          "bold-wrapped", "metro-year-map", "gameboy-rpg-cartridge", "retro-os-desktop"}


class AnnualTemplates(unittest.TestCase):
    def generate(self, style, example=EXAMPLE, data=None):
        payload = data if data is not None else json.loads(FIXTURE.read_text(encoding="utf-8"))

        def query(command, **kwargs):
            self.assertEqual(command[0], "wxkit")
            self.assertIn(command[1], {"report", "emoji", "messages", "sns", "favorites", "extras"})
            if command[1] in {"report", "emoji"}:
                body = payload if command[1] == "report" else {"items": []}
            else:
                from test_annual_extensions import interaction_query
                body = interaction_query(*command[1:])
            return subprocess.CompletedProcess(command, 0, json.dumps(body).encode(), b"")

        with tempfile.TemporaryDirectory() as directory:
            home = Path(directory)
            with patch.dict(os.environ, {"WXKIT_TEMPLATE": style, "WXKIT_SKILL_DIR": str(SKILL)}), \
                    patch.object(Path, "home", return_value=home), \
                    patch("subprocess.run", side_effect=query), contextlib.redirect_stdout(io.StringIO()):
                exec(compile(example, "annual-report.md", "exec"), {})
            output = home / "wxkit-2026.html"
            page = output.read_text(encoding="utf-8")
            embedded = re.search(r'<script [^>]*type="application/json"[^>]*>(.*?)</script>', page, re.S)
            actual = json.loads(embedded[1])
            extra = actual.pop("annual_extensions", None)
            if extra is not None:
                self.assertEqual(set(extra["sections"]), {"voice", "sns", "favorites", "files"})
            self.assertEqual(actual, payload)
            if os.name == "posix":
                self.assertEqual(output.stat().st_mode & 0o777, 0o600)
            return page

    def test_all_templates_use_documented_workflow(self):
        files = list((SKILL / "assets/templates").glob("*.html"))
        self.assertEqual(len(files), 9)
        for template in files:
            with self.subTest(template=template.stem):
                self.assertIn(f"../../assets/templates/{template.name}", WORKFLOW)
                self.assertEqual(template.read_text(encoding="utf-8").count("__WXKIT_REPORT_JSON__"), 1)
                page = self.generate(template.stem)
                embedded = re.search(r'<script [^>]*type="application/json"[^>]*>(.*?)</script>', page, re.S)
                sections = json.loads(embedded[1])["annual_extensions"]["sections"]
                for key in ("voice", "files", "favorites"):
                    self.assertIn(sections[key]["status"], {"ok", "partial"})
                self.assertEqual(sections["sns"]["reason"], "self_user_required")

    def test_json_script_escape_roundtrip(self):
        data = json.loads(FIXTURE.read_text(encoding="utf-8"))
        data["word_cloud"][0]["word"] = '</script><script>window.leak=1</script>__WXKIT_REPORT_JSON__'
        for theme in THEMES:
            with self.subTest(theme=theme):
                page = self.generate(theme, data=data)
                self.assertNotIn("<script>window.leak=1</script>", page)

    def test_documented_optional_extensions_run_without_private_content(self):
        example = EXAMPLE.replace("sns_user = None", 'sns_user = "my-id"').replace("sns_interactions = True", "sns_interactions = False")
        for template in (SKILL / "assets/templates").glob("*.html"):
            page = self.generate(template.stem, example)
            self.assertIn('"scope": "self_cached"', page)
            self.assertNotIn("PRIVATE CONTENT", page)
            self.assertNotIn("PRIVATE NAME", page)

    def test_documented_interaction_option_keeps_only_ranked_names(self):
        example = EXAMPLE.replace("sns_user = None", 'sns_user = "my-id"')
        for template in (SKILL / "assets/templates").glob("*.html"):
            page = self.generate(template.stem, example)
            self.assertIn("测试互动姓名a", page)
            for content in ("PRIVATE POST", "PRIVATE COMMENT", "person-a", "18446744073709551600"):
                self.assertNotIn(content, page)

    def test_old_template_names_resolve_to_merged_templates(self):
        for alias, canonical in {"convenience-receipt": "risograph-zine",
                                 "dendro-year-ring": "editorial-gallery",
                                 "gachapon-capsule": "bold-wrapped"}.items():
            with self.subTest(alias=alias):
                self.assertEqual(self.generate(alias), self.generate(canonical))
                self.assertFalse((SKILL / "assets/templates" / (alias + ".html")).exists())

    def test_explicit_opt_out_is_recorded(self):
        example = EXAMPLE.replace('extensions = {"voice", "sns", "favorites", "files"}', 'extensions = set()')
        page = self.generate("retro-os-desktop", example)
        embedded = re.search(r'<script [^>]*type="application/json"[^>]*>(.*?)</script>', page, re.S)
        sections = json.loads(embedded[1])["annual_extensions"]["sections"]
        self.assertTrue(all(row["status"] == "not_requested" for row in sections.values()))

    def test_wrong_scope_and_unknown_style_rejected(self):
        for theme in THEMES:
            with self.subTest(theme=theme), self.assertRaises(ValueError):
                self.generate(theme, EXAMPLE.replace('scope = ["--year", year]', 'scope = ["--since", "2026-01-01"]'))
        with self.assertRaises(ValueError):
            self.generate("../telemetry-dark")
        data = json.loads(FIXTURE.read_text(encoding="utf-8"))
        data["chat_username"] = "wxid_test"
        with self.assertRaises(ValueError):
            self.generate("cassette-mixtape", data=data)

    def test_inconsistent_totals_rejected(self):
        data = json.loads(FIXTURE.read_text(encoding="utf-8"))
        data["received"] += 1
        with self.assertRaises(ValueError):
            self.generate("convenience-receipt", data=data)


if __name__ == "__main__":
    unittest.main()
