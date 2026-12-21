import runpy
from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[1]
image_info = runpy.run_path(str(ROOT / "scripts/sticker_image.py"))["image_info"]


class StickerImage(unittest.TestCase):
    def test_gif_apng_and_webp_keep_animation_metadata(self):
        for suffix, mime in [("gif", "image/gif"), ("png", "image/png"), ("webp", "image/webp")]:
            with self.subTest(suffix=suffix):
                raw = (ROOT / "tests/fixtures" / ("animated-sticker." + suffix)).read_bytes()
                self.assertEqual(image_info(raw), {"mime": mime, "frame_count": 2, "animated": True})
                self.assertIsNone(image_info(raw[:20]))

    def test_static_thumbnail_is_not_claimed_to_be_animated(self):
        raw = (ROOT / "tests/fixtures/static-sticker.png").read_bytes()
        self.assertEqual(image_info(raw), {"mime": "image/png", "frame_count": 1, "animated": False})
        self.assertIsNone(image_info(b"not an image"))


if __name__ == "__main__":
    unittest.main()
