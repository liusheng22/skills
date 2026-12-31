import base64
import hashlib
import html
import json
import os
from pathlib import Path
import re
import struct
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch
import zlib

HERE = Path(__file__).resolve().parent
SCRIPTS = HERE.parent / "scripts"
sys.path.insert(0, str(SCRIPTS))
import extract_review_data as extract

CANARIES = (b"PRIVATE_CONTACT_SECRET", b"wxid_canary_secret", b"PRIVATE_GROUP_SECRET",
            b"PRIVATE_RAW_MESSAGE_SECRET", b"918276531")
FORBIDDEN = ("top_chats", "top_direct_chats", "top_group_chats", "top_sent_groups",
             "top_lurked_groups", "top_senders", "chat_username", "chat_name",
             "annual_extensions", "wxid")
RETIRED_COPY = (
    "换个维度 人人都是 离线留白 极简留白 社交两面性 社交半径 高频反射弧 表达生态 "
    "年度潮汐 沸腾日 神同步 名场面 图库供应商 秒回哲学 群气质标题 承包了 嘴替 "
    "手比脑子快 手指加了多少班 上下文控 红包气氛组 接梗天团"
).split()
CHAPTERS = {
    "personal": "聊了多少 回复速度 聊天作息 私聊与群聊 都发了什么 常用短句 年度斗图 年度名片".split(),
    "group": "这一群人 摸鱼与刷屏 发言榜 特别榜单 接话搭档 复读与热词 都发了什么 群聊名片".split(),
}
EXTRACT = "extract_review_data.py"
WEB = "build_interactive_html.py"
FILM = "build_hyperframes_project.py"


def invoke(name, *args, fail=False):
    # Empty executable search path makes an accidental fixture-to-CLI fallback harmless.
    run = subprocess.run([sys.executable, "-B", SCRIPTS/name, *args], capture_output=True,
                         env={**os.environ,"PATH":""})
    if fail != (run.returncode != 0):
        raise AssertionError(run.stderr.decode())


def embedded(path):
    source = path.read_text()
    if path.name == "index.html":
        fields = json.loads(html.unescape(re.search("data-composition-variables='([^']+)'", source)[1]))
        return {f["id"]:f["default"] for f in fields}
    return json.loads(re.search(r'<script id="review" type="application/json">(.*?)</script>', source)[1])


class Pipeline(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.html = self.root/"web.html"
        self.hf = self.root/"hf"

    def extract(self, mode="personal", *args):
        folder = self.root/mode
        invoke(EXTRACT, "--fixture", HERE/"fixtures"/(mode+"-sample.json"), "--mode", mode,
               "--offline", "--year", "2026", "--out-dir", folder, *args)
        self.review = folder/"review.json"
        return json.loads(self.review.read_text())

    def build(self, *options):
        invoke(WEB,"--review", self.review, "--output", self.html, *options)
        invoke(FILM,"--review", self.review, "--out-dir", self.hf, *options)

    def scan(self):
        for path in self.root.rglob("*"):
            if path.is_file():
                content = path.read_bytes()
                for token in CANARIES:
                    self.assertFalse(token in content, str(path))
                if path.suffix in (".json",".html",".js",".css",".md"):
                    for token in ("土" + "星", "热敏" + "小票", "星" + "轨", "planet" + "_id",
                                  "act5-" + "orbits", "receipt" + "-paper"):
                        self.assertFalse(token.encode() in content, str(path))
                    for phrase in RETIRED_COPY:
                        self.assertFalse(phrase.encode() in content, (path, phrase))
                    for name in FORBIDDEN:
                        self.assertFalse(name.encode() in content, (path,name))
                    self.assertIsNone(re.search(rb"{{\s*[\w.]+\s*}}|__[A-Z]+_PLACEHOLDER__",content))

    def test_default_light_and_explicit_dark(self):
        for mode in ("personal", "group"):
            self.extract(mode)
            for args, expected in (((), "light"), (("--theme", "dark"), "dark")):
                with self.subTest(mode=mode, args=args):
                    self.hf = self.root / (mode + "-" + expected)
                    self.build(*args)
                    self.assertEqual(embedded(self.html)["values"]["theme"], expected)
                    self.assertEqual(embedded(self.hf / "index.html")["theme"], expected)
                    page = self.html.read_text()
                    self.assertLess(page.index('data-theme="1"'), page.index('data-theme="0"'))
                    for path in (self.hf / "compositions").glob("*.html"):
                        self.assertIn(f'"theme":"{expected}"', path.read_text())

    def test_modes_themes_privacy_and_contract(self):
        for mode, count, seconds in (("personal",8,40),("group",8,40)):
            report = self.extract(mode)
            for theme in ("dark","light"):
                with self.subTest(mode=mode,theme=theme):
                    self.hf = self.root/(mode+"-"+theme)
                    self.html = self.root/(mode+"-"+theme+".html")
                    self.build("--mode",mode,"--theme",theme)
                    self.scan()
                    page = self.html.read_text()
                    self.assertEqual([c["title"] for c in embedded(self.html)["chapters"]], CHAPTERS[mode])
                    for label in ("分享设置", "深色模式", "浅色模式", "年度标签", "全年聊天日历"):
                        self.assertIn(label, page)
                    renderer = (self.hf/"assets/renderer.js").read_text()
                    for phrase in ("不光看话多，各有各的绝活", "不止发言总数，还有这些第一", "单项第一",
                                   "今年在微信上聊了多少？", "在，刚看到", " 个聊天占了全年 ", "1 分钟内回复"):
                        self.assertIn(phrase, page)
                        self.assertIn(phrase, renderer)
                    self.assertIn('id="device"',page)
                    self.assertIn('id="picker"',page)
                    self.assertNotRegex(page,r'https?://|unsafe-inline|unsafe-eval')
                    self.assertIn("default-src 'none'",page)
                    for tag in ("style","script"):
                        body = re.search(f"<{tag}>(.*?)</{tag}>",page,re.S)[1]
                        digest = base64.b64encode(hashlib.sha256(body.encode()).digest()).decode()
                        self.assertIn("sha256-"+digest,page)
                    self.assertEqual(embedded(self.html)["data"],report)
                    self.assertEqual(embedded(self.html)["values"]["theme"],theme)
                    index = self.hf/"index.html"
                    self.assertEqual(embedded(index)["theme"],theme)
                    self.assertEqual(json.loads((self.hf/"data/review.json").read_text()),report)
                    self.assertIn('data-height="1440"',(self.hf/"poster/poster-3x4.html").read_text())
                    self.assertIn(f'data-duration="{seconds}"',index.read_text())
                    self.assertEqual((self.hf/"poster/assets/renderer.js").read_bytes(),
                                     (self.hf/"assets/renderer.js").read_bytes())
                    for item in report.get("stickers", []):
                        self.assertEqual((self.hf/"poster"/item["src"]).read_bytes(),
                                         (self.hf/item["src"]).read_bytes())
                    film = (self.hf/"assets/film.js").read_text()
                    style = (self.hf/"assets/film.css").read_text()
                    self.assertIn('href="assets/film.css"',index.read_text())
                    self.assertIn('src="assets/film.js"',index.read_text())
                    self.assertNotIn('renderer.js',index.read_text())
                    self.assertIn('@font-face',style)
                    self.assertNotIn('#root',style)
                    self.assertNotRegex(style, r"\btransform\s*:")
                    for module in ("model.js","faces.js","film.js"):
                        self.assertIn((SCRIPTS/module).read_text(),film)
                    for effect in ("strokeDashoffset","scaleY","clipPath","data-count","back.out","power3.in"):
                        self.assertIn(effect,film)
                    self.assertNotRegex(film,r"Date\.now|Math\.random|(?:gsap|tl)\.from\(|repeat:\s*-1|drawPoster")
                    card = (self.hf/"poster/poster-3x4.html").read_text()
                    self.assertIn('window.paintReview(',card)
                    self.assertIn('<canvas',card)
                    motion = json.loads((self.hf/"index.motion.json").read_text())
                    self.assertEqual(motion["duration"],seconds)
                    self.assertEqual([a["fromSec"] for a in motion["assertions"] if a["kind"]=="visibleDuring"],
                                     [i+.05 for i in ([0,4,9,14,19,24,29,35] if mode=="personal" else range(0,40,5))])
                    scenes = list((self.hf/"compositions").glob("*.html"))
                    self.assertEqual(len(scenes),count)
                    for file in scenes:
                        name = file.stem
                        self.assertIn(f'id="{name}" class="clip" data-composition-id="{name}"',index.read_text())
                        scene = file.read_text().strip()
                        self.assertNotIn("<canvas",scene)
                        self.assertIn("window.mountReviewFilm(",scene)
                        self.assertEqual(scene.count('gsap.timeline({ paused: true })'),1)
                        self.assertIn(f'id="{name}-stage"',scene)
                        self.assertTrue(scene.startswith("<template>") and scene.endswith("</template>"))
                        self.assertIn(f'window.__timelines["{name}"] = tl',scene)
                        self.assertNotRegex(scene,r"Date\.now|Math\.random|(?:gsap|tl)\.from\(|repeat:\s*-1")
                    if mode=="group":
                        self.assertEqual(embedded(index)["safety"],"仅本机统计 · 未读正文 · 未上传")
                        self.assertEqual(embedded(self.html)["values"]["safety"],embedded(index)["safety"])
                        self.assertEqual(embedded(index)["group_name"], "某微信群")
                        self.assertEqual([embedded(index)[f"title_{i}"] for i in range(5)],
                                         ["头号话痨","全勤选手","接话很快","常来冒泡","捧场王"])
                        self.assertEqual(report["revoked"],57)
                        self.assertEqual(report["awards"],[dict(member_id=f"M{i:02}", count=n)
                                         for i,n in enumerate([6214,5403,4462,3684,2822],1)])
                        self.assertEqual(len(report["emoji"]),3)

    def test_animated_pool_swap_and_hide(self):
        d = self.extract()
        self.assertEqual(len(d["stickers"]),15)
        self.assertTrue(all(s["frames"]==16 for s in d["stickers"]))
        self.assertIn("候选 07",(self.review.parent/"stickers-contact-sheet.html").read_text())
        self.assertEqual(len(d["monthly"]),12)
        self.assertEqual(sum(x["total"] for x in d["monthly"]),d["total_messages"])
        self.assertEqual(sum(x["total"] for x in d["daily"]),d["total_messages"])
        self.assertEqual(d["lexicon"],[])
        self.build("--swap-sticker","slot=2","candidate=7")
        src=d["stickers"][6]["src"]
        web=embedded(self.html)
        for v in (web["values"],embedded(self.hf/"index.html")):
            self.assertEqual(v["sticker_2_src"],src)
            self.assertEqual(v["sticker_2_count"],d["stickers"][6]["count"])
        raw=json.loads((HERE/"fixtures/personal-sample.json").read_text())
        original=base64.b64decode(raw["top_sent_stickers"][6]["data_uri"].split(",")[1])
        self.assertEqual((self.hf/src).read_bytes(),original)
        self.assertEqual(base64.b64decode(web["images"][src].split(",")[1]),original)
        scene=(self.hf/"compositions/act7-stickers.html").read_text()
        self.assertIn(f'id="act7-stickers-image-2" src="{src}"',scene)
        self.assertIn(f'"sticker_2_count":{d["stickers"][6]["count"]}',scene)
        self.assertIn('id="act7-stickers-preview-2" src="assets/stickers/07-still.gif"',scene)
        self.assertIn('.wx .sticker video', (self.hf/"assets/film.css").read_text())
        self.assertIn('src="assets/stickers/07-still.gif"',(self.hf/"compositions/act8-pass.html").read_text())
        still = (self.hf/src).with_name("07-still.gif").read_bytes()
        self.assertEqual(extract.image_info(still),("gif",1))
        self.assertIn(f'"sticker_2_src":"{src}"',scene)
        invoke(FILM,"--out-dir",self.hf,"--swap-sticker","slot=2","candidate=0",
               "--set-var","show_act6_lexicon=false","--set-var","closing=下一年","--theme","editorial-light")
        index=self.hf/"index.html"
        self.assertEqual(embedded(index)["sticker_2_src"],"")
        self.assertNotIn('id="act6-lexicon"',index.read_text())
        self.assertNotIn('act7-stickers-image-2',(self.hf/"compositions/act7-stickers.html").read_text())
        self.assertEqual(json.loads((self.hf/"index.motion.json").read_text())["duration"],35)
        self.assertIn('data-duration="35"',index.read_text())
        self.assertIn("下一年",(self.hf/"poster/poster-3x4.html").read_text())
        self.scan()

    def test_small_limit_and_copy_reprojection(self):
        d=self.extract("personal","--max-sticker-bytes","15")
        self.assertEqual(d["stickers"],[])
        d["annual_extensions"]={"leak":"PRIVATE_RAW_MESSAGE_SECRET"}
        self.review.write_text(json.dumps(d))
        copy=self.root/"copy.json"
        copy.write_text(json.dumps({"persona":"晚上常在线","show_late_night":False}))
        self.build("--copy-json",copy)
        for target in (self.html,self.hf/"data/review.json"):
            self.assertNotIn("PRIVATE_RAW_MESSAGE_SECRET",target.read_text())
        self.assertIn("晚上常在线",self.html.read_text())
        self.assertFalse(embedded(self.hf/"index.html")["show_late_night"])

    def test_invalid_asset_and_mixed_mode(self):
        d=self.extract()
        invoke(WEB,"--review",self.review,"--mode","group","--output",self.html,fail=True)
        d["stickers"][0]["src"]="../bad.gif"
        self.review.write_text(json.dumps(d))
        invoke(WEB,"--review",self.review,"--output",self.html,fail=True)

    def test_group_reanonymize(self):
        self.extract("group")
        self.build("--set-var","anonymous_members=false","--set-var","member_0=合成昵称")
        self.assertIn("合成昵称",self.html.read_text())
        invoke(FILM,"--out-dir",self.hf,"--set-var","anonymous_members=true")
        for file in self.hf.rglob("*.html"):
            self.assertNotIn("合成昵称",file.read_text())

    def test_group_local_names_default_and_anonymous_opt_out(self):
        fixture = self.root / "named-group.json"
        fixture.write_text(json.dumps({
            "year": 2026,
            "tz": "+08:00",
            "total_messages": 100,
            "chat_name": "周末羽毛球<2026>",
            "member_count": 12,
            "top_senders": [
                {"sender_username": "", "sender_name": "未知", "count": 999},
                {"sender_username": "u_a", "sender_name": "阿明", "count": 40},
                {"sender_username": "u_b", "group_display_name": "球馆小林", "sender_name": "林", "count": 30},
                {"sender_username": "wxid_canary_secret", "sender_name": "wxid_canary_secret", "count": 20},
            ],
        }), encoding="utf-8")
        out_dir = self.root / "named"
        invoke(EXTRACT, "--mode", "group", "--fixture", fixture, "--offline", "--out-dir", out_dir)
        review_text = (out_dir / "review.json").read_text(encoding="utf-8")
        self.assertNotIn("周末羽毛球", review_text)
        self.assertNotIn("阿明", review_text)
        self.assertNotIn("球馆小林", review_text)
        self.assertEqual([x["count"] for x in json.loads(review_text)["awards"]], [40, 30, 20])
        names = json.loads((out_dir / "names.local.json").read_text(encoding="utf-8"))
        self.assertEqual(names["group_name"], "周末羽毛球‹2026›")
        self.assertEqual(names["members"], {"M01": "阿明", "M02": "球馆小林"})
        self.review = out_dir / "review.json"
        self.build()
        web = embedded(self.html)
        self.assertFalse(web["values"]["anonymous"])
        self.assertFalse(web["values"]["anonymous_members"])
        self.assertEqual(web["values"]["group_name"], "周末羽毛球‹2026›")
        self.assertEqual(web["values"]["member_0"], "阿明")
        self.assertEqual(web["values"]["member_1"], "球馆小林")
        self.assertEqual(web["values"]["member_2"], "神秘群友 C")
        self.assertIn("周末羽毛球‹2026›", (self.hf / "compositions/group1-cover.html").read_text())
        self.assertIn("阿明", (self.hf / "compositions/group3-awards.html").read_text())
        self.assertIn("球馆小林", (self.hf / "poster/poster-3x4.html").read_text())
        # Re-editing preserves real names; --anonymous scrubs them completely.
        invoke(FILM, "--out-dir", self.hf, "--theme", "dark")
        self.assertEqual(embedded(self.hf / "index.html")["group_name"], "周末羽毛球‹2026›")
        self.assertEqual(embedded(self.hf / "index.html")["member_0"], "阿明")
        invoke(FILM, "--out-dir", self.hf, "--anonymous")
        for file in self.hf.rglob("*.html"):
            body = file.read_text(encoding="utf-8")
            self.assertNotIn("周末羽毛球", body)
            self.assertNotIn("阿明", body)
            self.assertNotIn("球馆小林", body)
        anon_html = self.root / "anon.html"
        invoke(WEB, "--review", self.review, "--output", anon_html, "--anonymous")
        self.assertTrue(embedded(anon_html)["values"]["anonymous"])
        self.assertNotIn("阿明", anon_html.read_text(encoding="utf-8"))
        # --anonymous on extract skips writing names.local.json.
        anon_dir = self.root / "anon-extract"
        invoke(EXTRACT, "--mode", "group", "--fixture", fixture, "--offline", "--anonymous", "--out-dir", anon_dir)
        self.assertFalse((anon_dir / "names.local.json").exists())

    def test_deep_group_local_names_stream(self):
        rows = self.stream_rows()
        for row in rows:
            row["chat_name"] = "深夜吹水小分队"
            uid = row.get("sender_username", "")
            if uid.endswith("a"):
                row["group_display_name"] = "熬夜冠军老张"
                row["sender_name"] = "张"
            elif uid.endswith("b"):
                row["group_display_name"] = "早起小陈"
            elif uid.endswith("c"):
                row["sender_name"] = "路人丙"
        fixture = self.root / "deep-named.json"
        fixture.write_text(json.dumps({"year": 2026, "total_messages": len(rows), "messages": rows}), encoding="utf-8")
        out_dir = self.root / "deep-named"
        invoke(EXTRACT, "--mode", "group", "--deep-group", "--count-words", "--fixture", fixture, "--out-dir", out_dir)
        review_text = (out_dir / "review.json").read_text(encoding="utf-8")
        for label in ("深夜吹水小分队", "熬夜冠军老张", "早起小陈", "路人丙"):
            self.assertNotIn(label, review_text)
        names = json.loads((out_dir / "names.local.json").read_text(encoding="utf-8"))
        self.assertEqual(names["group_name"], "深夜吹水小分队")
        self.assertEqual(names["members"], {"M01": "熬夜冠军老张", "M02": "早起小陈", "M03": "路人丙"})
        self.review = out_dir / "review.json"
        self.build()
        self.assertIn("熬夜冠军老张", (self.hf / "compositions/group4-honors.html").read_text())
        self.assertIn("早起小陈", (self.hf / "compositions/group5-pairs.html").read_text())
        self.assertIn("深夜吹水小分队", self.html.read_text(encoding="utf-8"))

    def test_group_owner_in_top_and_lurking_outside_top(self):
        # Case 1: Owner is M02 (in Top 5)
        fx1 = self.root / "owner-top.json"
        fx1.write_text(json.dumps({
            "year": 2026,
            "tz": "+08:00",
            "total_messages": 100,
            "chat_name": "核心项目群",
            "top_senders": [
                {"sender_username": "u1", "sender_name": "话痨甲", "count": 40},
                {"sender_username": "u2", "sender_name": "群主老王", "count": 30},
            ],
            "group_owner": {"username": "u2", "display_name": "群主老王", "count": 30, "rank": 2, "share": 0.3},
        }), encoding="utf-8")
        out1 = self.root / "owner-top"
        invoke(EXTRACT, "--mode", "group", "--fixture", fx1, "--offline", "--out-dir", out1)
        rev1 = json.loads((out1 / "review.json").read_text(encoding="utf-8"))
        self.assertEqual(rev1["group_owner"]["member_id"], "M02")
        self.assertEqual(rev1["group_owner"]["count"], 30)
        self.assertEqual(rev1["group_owner"]["rank"], 2)
        self.assertEqual(rev1["group_owner"]["share"], 30.0)
        self.assertNotIn("群主老王", (out1 / "review.json").read_text(encoding="utf-8"))
        self.review = out1 / "review.json"
        self.build()
        web1 = embedded(self.html)
        self.assertNotIn("owner_name", web1["values"])
        self.assertEqual(web1["values"]["member_1"], "群主老王")
        self.assertFalse(web1["values"]["show_group_owner"])
        self.assertFalse((self.hf / "compositions/group-owner.html").exists())
        self.assertIn("群主老王", (self.hf / "compositions/group3-awards.html").read_text())

        # Case 1b: --owner-edition enables the dedicated 9th scene in HTML & HyperFrames
        owner_html = self.root / "owner-edition.html"
        owner_hf = self.root / "owner-edition-hf"
        invoke(WEB, "--review", self.review, "--output", owner_html, "--owner-edition")
        invoke(FILM, "--review", self.review, "--out-dir", owner_hf, "--owner-edition")
        self.assertTrue(embedded(owner_html)["values"]["show_group_owner"])
        self.assertTrue((owner_hf / "compositions/group-owner.html").exists())
        self.assertIn("群主老王", (owner_hf / "compositions/group-owner.html").read_text())

        # Case 2: Owner is lurking (0 messages, outside M01..M12)
        fx2 = self.root / "owner-lurk.json"
        fx2.write_text(json.dumps({
            "year": 2026,
            "tz": "+08:00",
            "total_messages": 100,
            "chat_name": "潜水大群",
            "top_senders": [
                {"sender_username": "u1", "sender_name": "话痨甲", "count": 40},
            ],
            "group_owner": {
                "username": "u_boss",
                "display_name": "神秘大老板",
                "count": 0,
                "rank": None,
                "share": 0.0,
                "active_days": 0,
                "by_type": {},
            },
        }), encoding="utf-8")
        out2 = self.root / "owner-lurk"
        invoke(EXTRACT, "--mode", "group", "--fixture", fx2, "--offline", "--out-dir", out2)
        rev2 = json.loads((out2 / "review.json").read_text(encoding="utf-8"))
        self.assertIsNone(rev2["group_owner"]["member_id"])
        self.assertEqual(rev2["group_owner"]["count"], 0)
        self.assertEqual(rev2["group_owner"]["active_days"], 0)
        self.assertNotIn("神秘大老板", (out2 / "review.json").read_text(encoding="utf-8"))
        self.review = out2 / "review.json"
        self.html = self.root / "owner-lurk.html"
        self.hf = self.root / "owner-lurk-hf"
        self.build("--owner-edition")
        self.assertEqual(embedded(self.html)["values"]["owner_name"], "神秘大老板")
        self.assertIn("神秘大老板", (self.hf / "compositions/group1-cover.html").read_text())
        self.assertIn("神秘大老板", (self.hf / "compositions/group-owner.html").read_text())
        invoke(FILM, "--out-dir", self.hf, "--anonymous")
        for file in self.hf.rglob("*.html"):
            self.assertNotIn("神秘大老板", file.read_text(encoding="utf-8"))

        # Case 3: Deep group stream computes owner active_days, peak_hour, icebreaker, quoted, top_partner
        rows = self.stream_rows()
        for row in rows:
            row["chat_name"] = "深度群主测试群"
            uid = row.get("sender_username", "")
            if uid.endswith("a"):
                row["group_display_name"] = "深度群主A"
            elif uid.endswith("b"):
                row["group_display_name"] = "捧哏B"
        fx3 = self.root / "owner-deep.json"
        fx3.write_text(json.dumps({
            "year": 2026,
            "tz": "+08:00",
            "total_messages": len(rows),
            "messages": rows,
            "group_owner": {"username": "wxid_canary_secreta", "display_name": "深度群主A", "count": 5, "rank": 1, "share": 5 / len(rows)},
        }), encoding="utf-8")
        out3 = self.root / "owner-deep"
        invoke(EXTRACT, "--mode", "group", "--deep-group", "--fixture", fx3, "--out-dir", out3)
        rev3 = json.loads((out3 / "review.json").read_text(encoding="utf-8"))
        go = rev3["group_owner"]
        self.assertEqual(go["member_id"], "M01")
        self.assertEqual(go["active_days"], 1)
        self.assertEqual(go["quoted_count"], 1)
        self.assertEqual(go["red_packet_count"], 1)
        self.assertEqual(go["top_partner_id"], "M02")
        self.assertEqual(go["top_partner_count"], 6)
        self.assertNotIn("深度群主A", (out3 / "review.json").read_text(encoding="utf-8"))

    def test_owner_mode_full_pipeline_names_and_video(self):
        # 1. Fixture canary redaction & 7-scene 35s contract
        report = self.extract("owner")
        self.assertEqual(report["mode"], "owner")
        self.assertEqual(len(report["daily"]), 365)
        self.assertEqual(len(report["monthly"]), 12)
        self.assertEqual(sum(x["total"] for x in report["monthly"]), report["total_messages"])
        self.assertEqual(len(report["partners"]), 5)
        self.assertEqual(report["reply_buckets"]["under_1m_pct"], 74.0)
        self.build("--mode", "owner")
        self.scan()
        web = embedded(self.html)
        self.assertEqual(
            [c["title"] for c in web["chapters"]],
            "群主驾到 权威与翻车 水群与守门 说话怪癖 群主关系网 神图与口头禅 群主述职卡".split(),
        )
        self.assertEqual(len(report["stickers"]), 5)
        self.assertEqual(report["longest_absence"]["days"], 12)
        self.assertEqual(report["topic_killer_count"], 43)
        self.assertEqual(report["monologue"]["max_streak"], 14)
        self.assertEqual(report["ha_count"], 1428)
        self.assertEqual(len(list((self.hf / "compositions").glob("*.html"))), 7)
        self.assertIn('data-duration="35"', (self.hf / "index.html").read_text())
        self.assertIn('owner7-pass.html" data-hold data-start="30"', (self.hf / "index.html").read_text())

        # 2. Named owner mode via deep-group stream: review.json stays clean, HTML & video show real names
        rows = self.stream_rows()
        for row in rows:
            row["chat_name"] = "周末徒步领队群"
            uid = row.get("sender_username", "")
            if uid.endswith("a"):
                row["group_display_name"] = "领队老周"
            elif uid.endswith("b"):
                row["group_display_name"] = "副领队小陈"
        fx = self.root / "named-owner.json"
        fx.write_text(json.dumps({
            "year": 2026,
            "tz": "+08:00",
            "total_messages": len(rows),
            "active_days": 1,
            "member_count": 18,
            "messages": rows,
            "group_owner": {
                "username": "wxid_canary_secreta",
                "display_name": "领队老周",
                "count": 5,
                "rank": 1,
                "share": 5 / len(rows),
            },
        }), encoding="utf-8")
        out = self.root / "named-owner"
        invoke(EXTRACT, "--mode", "owner", "--deep-group", "--count-words", "--fixture", fx, "--out-dir", out)
        rev_text = (out / "review.json").read_text(encoding="utf-8")
        self.assertNotIn("周末徒步领队群", rev_text)
        self.assertNotIn("领队老周", rev_text)
        self.assertNotIn("副领队小陈", rev_text)
        names = json.loads((out / "names.local.json").read_text(encoding="utf-8"))
        self.assertEqual(names["group_name"], "周末徒步领队群")
        self.assertEqual(names["owner_name"], "领队老周")
        self.assertEqual(names["members"], {"M01": "副领队小陈"})
        rev_obj = json.loads(rev_text)
        self.assertIsNotNone(rev_obj["reply_median_minutes"])
        self.assertEqual(rev_obj["partners"], [{"member_id": "M01", "count": 6}])
        o_html = self.root / "named-owner.html"
        o_hf = self.root / "named-owner-hf"
        invoke(WEB, "--review", out / "review.json", "--output", o_html)
        invoke(FILM, "--review", out / "review.json", "--out-dir", o_hf)
        self.assertIn("领队老周", o_html.read_text(encoding="utf-8"))
        self.assertIn("副领队小陈", (o_hf / "compositions/owner5-circle.html").read_text(encoding="utf-8"))
        invoke(FILM, "--out-dir", o_hf, "--anonymous")
        for file in o_hf.rglob("*.html"):
            body = file.read_text(encoding="utf-8")
            self.assertNotIn("领队老周", body)
            self.assertNotIn("副领队小陈", body)
            self.assertNotIn("周末徒步领队群", body)

    def test_fixture_cannot_call_cli(self):
        with patch.object(extract,"query",side_effect=AssertionError("unexpected CLI")),patch.object(
            sys,"argv",[EXTRACT,"--fixture",str(HERE/"fixtures/personal-sample.json"),"--out-dir",
                        str(self.root),"--count-words"]):
            extract.main()
        self.scan()

    def test_word_pages_and_partial_data(self):
        from argparse import Namespace
        args=Namespace(year=2026,tz="+08:00")
        with patch.object(extract,"query",side_effect=[
            dict(messages=[{"text":"PRIVATE_RAW_MESSAGE_SECRET"}],has_more=True,next_cursor="a"),
            dict(messages=[{},{}],has_more=False)]) as query:
            self.assertEqual(extract.search_count(args,"好的"),3)
            self.assertIn("@me",query.call_args.args)
        with patch.object(extract,"query",return_value={}):
            self.assertIsNone(extract.search_count(args,"好的"))
        report=extract.project({"total_messages":0},"personal",2026,"+08:00")
        self.assertFalse(report["pins"] or report["lexicon"])

    def test_report_contract_and_averages(self):
        raw = json.loads((HERE/"fixtures/personal-sample.json").read_text())
        # Exercise the sparse report shape using only the bundled sample.
        raw.update(unknown_sender=10, received=raw["received"]-10, hits={},
                   top_chats=[dict(count=raw["total_messages"])])
        for key in ("group_messages", "direct_messages", "bidirectional_count", "quietest_day"):
            raw.pop(key, None)
        d = extract.project(raw, "personal", 2026, "+08:00")
        self.assertEqual(d["unknown_sender"], 10)
        self.assertEqual(d["received_chars"], 517910)
        self.assertEqual(d["workday_avg"], 113154 / 261)
        self.assertEqual(d["weekend_avg"], 34163 / 104)
        self.assertEqual(d["offline_days"], 14)
        self.assertEqual(d["peak_hour"], 21)
        self.assertEqual(d["quietest_day"], {"date":"2026-02-04", "count":3})
        self.assertEqual(d["daily"][0], {"date":"2026-01-01", "total":raw["daily"][0]["total"]})
        self.assertEqual(d["reply_buckets"]["m1_to_5_pct"], 22)
        self.assertEqual(d["pins"], [1])
        self.assertIsNone(d["duality"])
        self.assertFalse(any(token in json.dumps(d).encode() for token in CANARIES))
        self.assertFalse(d["lexicon"])

    def test_calendar_and_partial_inputs(self):
        raw = dict(year=2024, total_messages=3, active_days=1, hourly=[1, 2],
                   latest_sent_night="PRIVATE_CONTACT_SECRET", direct_self_reply_sample_count=1,
                   direct_self_reply_median_minutes=1, group_messages=1, direct_messages=2,
                   daily=[dict(date="2024-02-29",total=3),dict(date="2023-12-01",total=6)])
        d = extract.project(raw,"personal",2024,"+08:00")
        self.assertEqual(d["offline_days"],365)
        self.assertEqual(len(d["daily"]),1)
        self.assertEqual(d["hourly"],[])
        for key in ("reply_buckets","direct_self_reply_median_minutes","duality",
                    "workday_avg","weekend_avg","latest_sent_night"):
            self.assertIsNone(d[key],key)
        for invalid in (dict(skipped_shards=["x"]),dict(shard_errors=[{}]),
                        dict(sent=4,received=2,unknown_sender=0)):
            with self.assertRaises(ValueError):
                extract.project({**raw, **invalid},"personal",2024,"+08:00")

    def test_second_boundary_nested_values_and_words(self):
        d = self.extract("personal","--count-words")
        self.assertEqual(d["lexicon"][0],dict(word="好的",count=945))
        self.assertEqual(len(d["top_emojis"]),5)
        self.assertEqual(d["duality"]["bidirectional_count"],329)
        self.assertAlmostEqual(d["duality"]["direct_sent_pct"],84,places=1)
        self.assertAlmostEqual(d["top5_share"],.61,places=3)
        self.assertEqual(d["reply_buckets"]["under_1m_pct"],64)
        self.assertEqual(d["by_type"]["red_packet"],48)
        bad="PRIVATE_RAW_MESSAGE_SECRET"
        for k in ("daily","monthly","stickers","lexicon","top_emojis"):
            d[k][0]["extra"]=bad
        for k in ("peak_day","reply_buckets","by_type","duality"):
            d[k]["extra"]=bad
        d["lexicon"].append(dict(word=bad,count=8888))
        d["top_emojis"].append(dict(label=bad,count=8888))
        d["stickers"][0]["frames"]=999
        self.review.write_text(json.dumps(d))
        self.build()
        self.review.unlink()
        self.scan()
        public=embedded(self.html)["data"]
        self.assertEqual(public["stickers"][0]["frames"],16)
        self.assertEqual(public, json.loads((self.hf/"data/review.json").read_text()))

    def test_minimal_reports(self):
        for mode in ("personal","group"):
            with self.subTest(mode=mode):
                self.hf=self.root/(mode+"-film")
                self.review=self.root/(mode+".json")
                raw={"year":2024,"mode":mode,"tz":"+08:00","total_messages":0}
                self.review.write_text(json.dumps(raw))
                self.build()
                d=embedded(self.html)["data"]
                if mode=="personal":
                    self.assertIsNone(d["offline_days"])
                    self.assertFalse(d["stickers"] or d["lexicon"] or d["duality"])
                else:
                    self.assertIsNone(d["revoked"])
                    self.assertFalse(d["awards"] or d["emoji"])
                self.assertNotRegex(self.html.read_text(),r"147,317|2026|1,240|42 秒|未命名群友")
        self.scan()

    def test_group_only_explicit_revoke(self):
        raw=dict(total_messages=16,by_type={"system":13,"red_packet":2,"amount_fen":918276531},
                 top_senders=[dict(name="PRIVATE_CONTACT_SECRET",count=n) for n in range(1,7)])
        d=extract.project(raw,"group",2026,"+08:00")
        self.assertEqual(d["by_type"],{"red_packet":2})
        self.assertEqual([a["count"] for a in d["awards"]],[6,5,4,3,2])
        self.assertIsNone(d["revoked"])
        raw["by_type"]["revoke"]=0
        self.assertEqual(extract.project(raw,"group",2026,"+08:00")["revoked"],0)

    def test_group_contract_and_redaction(self):
        d = self.extract("group")
        self.assertEqual(sum(day["total"] for day in d["daily"]), 49096)
        self.assertEqual(sum(m["total"] for m in d["monthly"]), 49096)
        self.assertEqual((len(d["daily"]), len(d["monthly"]), sum(d["hourly"])), (365, 12, 49096))
        self.assertEqual(sum(day["total"]>0 for day in d["daily"]), 328)
        self.assertEqual([day["count"] for day in d["boil_days"]], [951,782,690])
        self.assertEqual(d["slacking"],dict(work_pct=61.0009, peak_weekday=3, peak_hour=15))
        self.assertEqual(round(d["top5_share"]),46)
        self.assertEqual(len(d["special_awards"]),6)
        self.assertEqual(d["red_packet"]["top_sender_id"],d["most_quoted"]["member_id"])
        self.assertEqual(d["longest_silence"]["breaker_id"],d["pairs"][0]["b_id"])
        self.assertEqual(d["active_speakers"],41)
        self.assertEqual([x["word"] for x in d["lexicon"]],["哈哈哈","+1","牛","确实","离谱"])
        for key in ("red_packet","most_quoted","burst_per_min","longest_silence","echo","slacking",
                    "revoked_peak_day","special_awards"):
            d[key]["raw"]="PRIVATE_RAW_MESSAGE_SECRET"
        for key in ("awards","pairs","boil_days","lexicon","monthly","daily"):
            d[key][0]["name"]="PRIVATE_CONTACT_SECRET"
        d["special_awards"]["night_owl"]["member_id"]="wxid_canary_secret"
        d["pairs"].append(dict(a_id="M13", b_id="M03", count=999))
        d["red_packet"]["amount"]=918276531
        d["by_type"]["transfer"]=918276531
        d["burst_per_min"]["time"]="PRIVATE_RAW_MESSAGE_SECRET"
        self.review.write_text(json.dumps(d))
        self.build()
        self.review.unlink()
        self.scan()
        web=embedded(self.html)
        self.assertNotIn("night_owl", web["data"]["special_awards"])
        self.assertIsNone(web["data"]["burst_per_min"])
        self.assertEqual(len(web["data"]["pairs"]),3)
        self.assertEqual(web["values"]["theme"],"light")
        self.assertFalse(web["values"]["show_red_packet"])
        self.assertEqual(web["values"]["member_7"],"神秘群友 H")
        invoke(FILM,"--out-dir",self.hf,"--set-var","show_group5_pairs=false",
               "--set-var","anonymous_members=false","--set-var","member_7=合成称呼")
        self.assertEqual(len(list((self.hf/"compositions").glob("*.html"))),7)
        self.assertIn('data-duration="35"',(self.hf/"index.html").read_text())
        self.assertIn("合成称呼",(self.hf/"compositions/group4-honors.html").read_text())
        invoke(FILM,"--out-dir",self.hf,"--set-var","anonymous_members=true")
        self.assertNotIn("合成称呼",(self.hf/"index.html").read_text())

    def test_group_work_hours_and_sparse_fallback(self):
        matrix=[[0]*24 for _ in range(7)]
        matrix[0][9], matrix[4][17], matrix[1][18], matrix[5][10]=1,2,3,4
        d=extract.project(dict(total_messages=10,heatmap=matrix),"group",2026,"+08:00")
        self.assertEqual(d["slacking"],dict(work_pct=30,peak_weekday=5,peak_hour=17))
        for key in ("pairs","special_awards","echo","lexicon","most_quoted","red_packet","revoked"):
            self.assertFalse(d[key])
        self.review=self.root/"review.json"
        self.review.write_text(json.dumps(d))
        self.build()
        self.assertEqual([c["slug"] for c in embedded(self.html)["chapters"] if c["enabled"]],
                         ["cover","pulse","pass"])
        self.assertEqual(len(list((self.hf/"compositions").glob("*.html"))),3)

    @staticmethod
    def stream_rows():
        def msg(minute,who,kind="text",text="+1"):
            return dict(sender_username="wxid_canary_secret"+who,msg_type=kind,content=text,
                        create_time="2026-01-01T"+minute+":00+08:00")
        return [msg("00:00","a"),msg("00:00","b"),msg("00:00","a"),msg("00:05","c"),
                msg("06:00","b","voice"),msg("06:01","a","image"),msg("06:04","b","file"),
                msg("06:05","a","red_packet"),msg("06:06","c","revoke"),
                dict(msg("06:07","b","quote"),quoted_sender_username="wxid_canary_secreta"),
                msg("06:09","a",text="PRIVATE_RAW_MESSAGE_SECRET")]

    def test_deep_fixture_cli(self):
        fixture = self.root/"sample.json"
        messages = self.stream_rows()
        fixture.write_text(json.dumps(dict(year=2026,total_messages=len(messages),messages=messages)))
        group = self.root/"group"
        invoke(EXTRACT, "--mode", "group", "--deep-group", "--count-words", "--fixture", fixture,
               "--out-dir", group)
        fixture.unlink()
        self.review=group/"review.json"
        self.build()
        page=embedded(self.html)
        self.assertEqual(len(page["data"]["daily"]),365)
        self.assertEqual(len(page["data"]["monthly"]),12)
        self.assertEqual(sum(page["data"]["hourly"]),len(messages))
        self.assertEqual(page["data"]["peak_month"]["month"],"2026-01")
        self.assertEqual(page["values"]["safety"], "仅本机统计 · 正文不留存 · 未上传")
        self.assertEqual(embedded(self.hf/"index.html")["safety"],page["values"]["safety"])
        self.assertEqual(page["data"]["lexicon"],[dict(word="+1",count=4)])
        self.scan()

    def test_group_stream(self):
        from group_stream import aggregate
        rows=self.stream_rows()
        n,data=aggregate(iter(rows),2026,"+08:00",extract.GROUP_WORDS)
        d=extract.project(dict(data,total_messages=n),"group",2026,"+08:00")
        self.assertEqual(d["active_speakers"],3)
        self.assertEqual(d["echo"],dict(events=1,max_streak=4))
        self.assertEqual(d["lexicon"],[dict(word="+1",count=4)])
        self.assertEqual(d["burst_per_min"]["count"],3)
        self.assertEqual(d["boil_days"][0]["peak_hour"],6)
        self.assertEqual(d["pairs"],[dict(a_id="M01",b_id="M02",count=6)])
        self.assertEqual(d["longest_silence"],dict(hours=5.92,breaker_id="M02"))
        self.assertEqual(d["red_packet"]["top_sender_id"],"M01")
        self.assertEqual(d["most_quoted"]["member_id"],"M01")
        self.assertEqual(d["revoked_peak_day"],dict(date="2026-01-01",count=1))
        self.assertEqual(len(d["special_awards"]),6)
        self.assertEqual(d["special_awards"]["early_bird"]["member_id"],"M02")
        self.assertFalse(any(token in json.dumps(data).encode() for token in CANARIES))
        for limited in [rows[:3],[rows[0],rows[1],rows[3]|dict(create_time="2026-01-01T00:05:01")]]:
            self.assertEqual(aggregate(limited,2026,"+08:00")[1]["echo"]["events"],0)
        with self.assertRaises(ValueError):
            aggregate(reversed(rows),2026,"+08:00")
        rows[0].pop("sender_username")
        self.assertNotIn("special_awards",aggregate(rows,2026,"+08:00")[1])

    @unittest.skipUnless(os.path.isdir("/dev/fd"),"descriptor pipes unavailable")
    def test_group_export_pipe_and_incomplete_receipt(self):
        from group_stream import export_stats
        from argparse import Namespace
        args=Namespace(year=2026,tz="+08:00",chat="PRIVATE_GROUP_SECRET",wxid=None)
        lines=self.stream_rows()
        original=subprocess.run
        folders=[]
        def fake(cmd, **kw):
            self.assertEqual(cmd[:3],["wxkit","messages","export"])
            self.assertIn("2026-12-31",cmd)
            path=cmd[cmd.index("--out")+1]
            self.assertTrue(path.startswith("/dev/fd/"))
            folders.append(Path(kw["cwd"]))
            script=("import sys,json; f=open(sys.argv[1],'wb'); f.write(sys.stdin.buffer.read()); "
                    "f.close(); print(json.dumps([{'count':11}]))")
            return original([sys.executable,"-B","-c",script,path],
                            input=b"\n".join(json.dumps(x).encode() for x in lines),**kw)
        with patch("group_stream.subprocess.run",side_effect=fake):
            d=export_stats(args,(),11)
            self.assertTrue(d["deep_group"])
            self.assertFalse(d["hits"])
            self.assertEqual(export_stats(args,(),10),{})
        self.assertFalse(any(p.exists() for p in folders))
        self.scan()

    def test_synthetic_webp_and_jpeg(self):
        # 8px crops of the same generated figures.
        jpeg = base64.b64decode(
            b"/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAMCAgICAgMCAgIDAwMDBAYEBAQEBAgGBgUGCQgKCgkICQkKDA8MCg"
            b"sOCwkJDRENDg8QEBEQCgwSExIQEw8QEBD/2wBDAQMDAwQDBAgEBAgQCwkLEBAQEBAQEBAQEBAQEBAQEBAQEBAQ"
            b"EBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBD/wAARCAAIAAgDAREAAhEBAxEB/8QAFAABAAAAAAAAAAAAAA"
            b"AAAAAACP/EACUQAAABCgcAAAAAAAAAAAAAABEAAQMEBRITFCEyAgYHFRciMf/EABQBAQAAAAAAAAAAAAAAAAAA"
            b"AAb/xAAiEQACAAQGAwAAAAAAAAAAAAAREgABAjEFExUhUWEiQsH/2gAMAwEAAhEDEQA/AGYkWNV+Xz5fws1c2U"
            b"7VnX5tJChRXrPADsIuhS6hBJzxbWst68tyB4LctwNgSeoUSpw/TnFLrf2bgfbDuP/Z")
        webp = base64.b64decode(
            b"UklGRhYDAABXRUJQVlA4WAoAAAASAAAABwAABwAAQU5JTQYAAAD/////AABBTk1GugAAAAAAAAAAAAcAAAcAAK"
            b"AAAAJBTFBIQQAAAAAAMc48Lc4/AABj/31s/3YADKj/6eb/txMu6P/////wPjHp//////FBMOr/////80ATq+rp"
            b"6eq3HAATMDExMRYAAFZQOCBYAAAA8AEAnQEqCAAIAAIANCWMAnQBDwlw2e8AAP7oqlH7twxwsmNQLD9EcHfYIv"
            b"dQrs+AMm7Vp8l3wmNIheiGMaKaW8YrSBJlc+9W5JxhOdBHNGvhdep4QuYAAEFOTUa2AAAAAAAAAAAABwAABwAA"
            b"oAAAAkFMUEhBAAAAAAAYgSAWgSEAAFX9ZFL9ZwABif/HwP+aBSbe/////+g0Men/////8kIy6v/////yQiDS//"
            b"///90tAUB7fHx8SAMAVlA4IFQAAAAQAgCdASoIAAgAAgA0JYwCdAXAAbGxWWMgAP7YdX0/mI4GDAGWNvJI0ppN"
            b"uXwVK1MUTzpXOlvOrFl1meYN6xHgFO9fcgqLiQKjmjXwuvU8I7AwAABBTk1GrAAAAAAAAAAAAAcAAAcAAKAAAA"
            b"JBTFBIQQAAAAAABSsIBSsIAAA920g420wAAG7/loj/gQAWwP/5+P/NIDHq//////JBMen/////8UEs5v/////v"
            b"PAuT4uHh4qASAFZQOCBKAAAAEAIAnQEqCAAIAAIANCWMAnQGKg8iX/gRwAD+yg3biuH5mnzLf+3DsXM6+XSrGf"
            b"P5HjffFIS++lnnUO7A1z/qUYcNb42op7yAAABBTk1GtgAAAAAAAAAAAAcAAAcAAKAAAAJBTFBIQQAAAAAAGIEg"
            b"FoEhAABV/WRS/WcAAYn/x8D/mgUm3v/////oNDHp//////JCMur/////8kIg0v/////dLQFAe3x8fEgDAFZQOC"
            b"BUAAAAEAIAnQEqCAAIAAIANCWMAnQFwAGxsVljIAD+2HV9P5iOBgwBljbySNKaTbl8FStTFE86VzpbzqxZdZnm"
            b"DesR4BTvX3IKi4kCo5o18Lr1PCOwMAAA")
        self.assertEqual(extract.image_info(jpeg),("jpg",1))
        self.assertEqual(extract.image_info(webp),("webp",4))
        for broken in (jpeg[:-1],webp[:-1]):
            with self.assertRaises(ValueError):
                extract.image_info(broken)

    def test_optional_page_sound(self):
        import wave
        self.extract("group")
        invoke(FILM,"--review",self.review,"--out-dir",self.hf)
        self.assertNotIn("<audio", (self.hf/"index.html").read_text())
        invoke(FILM,"--out-dir",self.hf,"--set-var","page_sound=true")
        index=(self.hf/"index.html").read_text()
        self.assertEqual(index.count('src="assets/page-turn.wav"'),8)
        self.assertEqual(index.count('data-hold '),1)
        self.assertRegex(index,r'group8-pass.html" data-hold data-start="35"')
        with wave.open(str(self.hf/"assets/page-turn.wav"), "rb") as sound:
            self.assertAlmostEqual(sound.getnframes()/sound.getframerate(),0.2)
        invoke(FILM,"--out-dir",self.hf,"--set-var","page_sound=false")
        self.assertNotIn("<audio", (self.hf/"index.html").read_text())
        self.scan()

    def test_shared_drafts_and_audio(self):
        import wave
        self.extract()
        copy = self.root/"choices.json"
        choices = [dict(keyword=word) for word in ("晚上常在线","白天忙","周末聊")]
        copy.write_text(json.dumps({"variants":choices}))
        audio = self.root/"silence.wav"
        with wave.open(str(audio),"wb") as f:
            f.setparams((1,2,8000,0,"NONE","not compressed"))
            f.writeframes(bytes(16000))
        invoke(WEB,"--review",self.review,"--output",self.html,"--copy-json",copy)
        self.assertEqual(embedded(self.html)["variants"],choices)
        invoke(FILM,"--review",self.review,"--out-dir",self.hf,"--copy-json",copy,"--bgm",audio)
        index = self.hf/"index.html"
        self.assertEqual(embedded(index)["keyword"],"晚上常在线")
        self.assertEqual((self.hf/"assets/bgm.wav").read_bytes(),audio.read_bytes())
        self.assertIn('data-volume="0.65" data-fade-in="0.8" data-fade-out="1.8"',index.read_text())
        copy.write_text(json.dumps({"variants":[{}, {}, {"chat_name":"bad"}]}))
        invoke(WEB,"--review",self.review,"--output",self.html,"--copy-json",copy,fail=True)

    def test_container_validation(self):
        for broken in (b"GIF89a", b"RIFF0000WEBP", b"\xff\xd8bad\xff\xd9", b"not an image"):
            with self.assertRaises(ValueError):
                extract.image_info(broken)
        def chunk(tag, data):
            return struct.pack(">I",len(data))+tag+data+struct.pack(">I",zlib.crc32(tag+data))
        png=b"\x89PNG\r\n\x1a\n"+chunk(b"IHDR",struct.pack(">IIBBBBB",1,1,8,6,0,0,0))
        pixels=zlib.compress(b"\0\xff\xff\xff\xff")
        end=chunk(b"IEND",b"")
        self.assertEqual(extract.image_info(png+chunk(b"IDAT",pixels)+end),("png",1))
        frame=struct.pack(">IIIIHH",1,1,0,0,1,10)+b"\0\0"
        anim=png+chunk(b"acTL",struct.pack(">II",2,0))+chunk(b"fcTL",bytes(4)+frame)
        anim+=chunk(b"IDAT",pixels)+chunk(b"fcTL",struct.pack(">I",1)+frame)
        anim+=chunk(b"fdAT",struct.pack(">I",2)+pixels)+end
        self.assertEqual(extract.image_info(anim),("png",2))
        for bad in (anim[:-1],png+chunk(b"tEXt",b"PRIVATE_RAW_MESSAGE_SECRET")+end):
            with self.assertRaises(ValueError):
                extract.image_info(bad)


if __name__=="__main__":
    unittest.main()
