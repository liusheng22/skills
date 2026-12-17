import hashlib
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

SCRIPTS = Path(__file__).resolve().parents[1] / "scripts"


class ChatExport(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.source = self.root / "chat.jsonl"
        self.file = self.root / "chat_assets" / "test.png"
        self.file.parent.mkdir()
        self.file.write_bytes(b"test")
        self.rows = [
            dict(chat_name="内部群", sender_name="张三", sender_username="wxid_demo",
                 content="张三 13800138000 test@example.org https://example.org/ 秘密", msg_type="text",
                 create_time=1709500000, raw="<raw>不可见</raw>"),
            dict(chat_name="内部群", sender_name="李四", content="<script>恶意</script>",
                 create_time=1700100000, msg_type="image",
                 media=dict(type="image", status="available", relative_path="chat_assets/test.png"))
        ]
        self.save()

    def save(self):
        self.source.write_text("".join(json.dumps(row) + "\n" for row in self.rows), encoding="utf-8")

    def invoke(self, script, *args, success=True):
        result = subprocess.run([sys.executable, "-B", str(SCRIPTS / script), self.source, *args],
                                cwd=self.root, capture_output=True, encoding="utf-8", timeout=5)
        self.assertEqual(result.returncode == 0, success, result.stderr)
        self.assertNotIn("Traceback", result.stderr)
        return json.loads(result.stdout) if result.stdout else None

    def test_receipt_and_assets(self):
        receipt = self.root / "receipt.json"
        receipt.write_text('[{"exported":2,"messages_complete":true}]')
        report = self.invoke("verify-export.py", "--receipt", receipt, "--manifest", "manifest")
        self.assertTrue(report["files_ok"])
        self.file.write_bytes(b"edited")
        self.assertEqual(self.invoke("verify-export.py", "--check", "manifest", success=False)["changed"],
                         ["chat_assets/test.png"])
        self.file.unlink()
        self.assertEqual(self.invoke("verify-export.py", success=False)["missing"], ["chat_assets/test.png"])
        receipt.write_text('{"incremental":true,"exported_total":3}')
        self.assertFalse(self.invoke("verify-export.py", "--receipt", receipt, success=False)["receipt_count_matches"])

    def test_corrupt_asset_before_first_manifest(self):
        target = self.file.with_name(hashlib.sha256(self.file.read_bytes()).hexdigest() + ".png")
        self.file.rename(target)
        rel = target.relative_to(self.root).as_posix()
        self.rows[1]["media"]["relative_path"] = rel
        self.save()
        self.assertTrue(self.invoke("verify-export.py")["files_ok"])
        target.write_bytes(b"corrupt")
        result = self.invoke("verify-export.py", "--manifest", "invalid", success=False)
        self.assertEqual(result["changed"], [rel])
        self.assertFalse((self.root / "invalid").exists())

    def test_wrong_receipt_same_count(self):
        receipt = self.root / "receipt.json"
        other = dict(exported=2, out="wrong.jsonl", messages_complete=True)
        for data in [other, dict(other, out="chat.jsonl", file_sha256="0" * 64)]:
            receipt.write_text(json.dumps(data))
            report = self.invoke("verify-export.py", "--receipt", receipt, "--manifest", "wrong", success=False)
            self.assertTrue(report["receipt_count_matches"])
            self.assertFalse(report["receipt_file_matches"])
            self.assertFalse(report["messages_complete"])
            self.assertFalse((self.root / "wrong").exists())
        receipt.write_text(json.dumps(dict(other, file_sha256=hashlib.sha256(self.source.read_bytes()).hexdigest())))
        self.assertTrue(self.invoke("verify-export.py", "--receipt", receipt)["receipt_file_matches"])

    def test_bad_media(self):
        for bad in ("bad", {}, {"status": "available", "type": "image"}):
            self.rows[1]["media"] = bad
            self.save()
            self.invoke("verify-export.py", success=False)
            self.invoke("render-chat.py", "--out", "bad", success=False)
            self.assertFalse((self.root / "bad").exists())

    def test_offline_pages(self):
        for theme in ("timeline", "bubble"):
            report = self.invoke("render-chat.py", "--template", theme, "--out", theme)
            self.assertEqual(report["pages"], 2)
            page = (self.root / theme / "p1.html").read_text(encoding="utf-8")
            self.assertIn("&lt;script&gt;恶意", page)
            self.assertIn("p2.html", page)
            self.assertEqual(next((self.root / theme / "assets").iterdir()).read_bytes(), b"test")
            self.invoke("render-chat.py", "--out", theme, success=False)

    def test_mask(self):
        for dest, flags in [("strict", []), ("text", ["--keep-text", "--mask", "秘密"])]:
            self.invoke("redact.py", "--out", dest, *flags)
            clean = (self.root / dest).read_text(encoding="utf-8")
            for value in ["内部群", "张三", "李四", "13800138000", "example.org", "秘密",
                          "不可见", "wxid_demo", "media", "test.png", "恶意"]:
                self.assertNotIn(value, clean)

    def test_long_text_and_overlapping_masks(self):
        self.rows[0]["content"] = "测" * 24000 + " 编号13800138000 wxid_hidden a@example.com"
        self.save()
        self.invoke("redact.py", "--out", "clean", "--keep-text", "--mask", "编号138")
        text = json.loads((self.root / "clean").read_text(encoding="utf-8").splitlines()[0])["content"]
        self.assertEqual(text, "测" * 24000 + " [已遮盖] [已遮盖] [已遮盖]")

    def test_reject_traversal_and_source_writes(self):
        self.rows[1]["media"]["relative_path"] = "../test.png"
        self.save()
        self.invoke("render-chat.py", "--out", "unsafe", success=False)
        self.assertFalse((self.root / "unsafe").exists())
        self.invoke("redact.py", "--out", "xwechat_files/unsafe", success=False)
        self.assertFalse((self.root / "xwechat_files").exists())


if __name__ == "__main__":
    unittest.main()
