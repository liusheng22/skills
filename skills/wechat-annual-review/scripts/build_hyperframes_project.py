"""Scaffold or re-edit a self-contained local HyperFrames project."""
import argparse
import random
import wave
from html import unescape
import json
from pathlib import Path
import re
import shutil
import sys

sys.dont_write_bytecode = True
from extract_review_data import image_info, save
from frames import PERSONAL, GROUP, scenes_for, animation_script, artwork, film_renderer, html_scene
from review import clean, configure, defaults, valid_copy, swap, THEMES


def schema(v):
    fields = []
    for key,value in v.items():
        field = dict(id=key,label=key,default=value,type="boolean" if type(value) is bool else
                     "number" if type(value) is int else "string")
        if key=="theme":
            field.update(type="enum",options=[dict(value=t,label=t) for t in THEMES])
        fields.append(field)
    return json.dumps(fields,ensure_ascii=False,separators=(",",":")).replace("&","&amp;").replace(
        "'", "&#39;").replace("<","&lt;").replace(">","&gt;")


def page_sound(root):
    """Short, non-musical paper rustle for optional chapter transitions."""
    rate = 16000
    rng = random.Random(0)
    asset = "assets/page-turn.wav"
    with wave.open(str(root / asset), "wb") as wav:
        wav.setparams((1, 1, rate, 0, "NONE", ""))
        samples = bytearray()
        prev = 0
        for i in range(rate // 5):
            t = i / (rate // 5)
            noise = rng.uniform(-1, 1)
            envelope = min(1, 18 * t) * (1 - t) ** 3
            samples.append(round(128 + 47 * (noise - prev) * envelope))
            prev = noise
        wav.writeframes(samples)
    return asset


def generate(root,d,v,bgm):
    scenes, _ = scenes_for(d)
    if d["mode"] == "group":
        for former in ("group4-vibes", "group5-pass"):
            (root/"compositions"/f"{former}.html").unlink(missing_ok=True)
    # The closing card holds still. Keep original animated files for the chat and poster.
    for item in d.get("stickers", []):
        path = root/item["src"]
        if path.suffix == ".gif":
            raw, ends = path.read_bytes(), []
            image_info(raw, gif_frame_ends=ends)
            path.with_name(path.stem+"-still.gif").write_bytes(raw[:ends[0]] + b";")
    start, hosts = 0, []
    assertions = [dict(kind="keepsMoving", maxStaticSec=3)]
    rustle = page_sound(root) if v["page_sound"] and not bgm else None
    for i, (name, length) in enumerate(scenes):
        src = f"compositions/{name}.html"
        if not v["show_"+name.replace("-","_")]:
            (root/src).unlink(missing_ok=True)
            continue
        (root/src).write_text(html_scene(name,i,d,v,length),encoding="utf-8")
        assertions.append(dict(kind="visibleDuring", selector=f"#{name}-stage header",
                               fromSec=start+0.05, toSec=start+length-0.1))
        hold = "data-hold " if name.endswith("-pass") else ""
        hosts.append(f'<div id="{name}" class="clip" data-composition-id="{name}" data-composition-src="{src}" '
                     f'{hold}data-start="{start:g}" data-duration="{length:g}" data-track-index="1" '
                     'data-track-kind="graphics" data-width="1080" data-height="1920"></div>')
        if rustle:
            hosts.append(f'<audio id="turn-{i}" class="clip" data-start="{start:g}" data-duration="0.2" '
                         f'data-track-index="2" data-volume="0.32" src="{rustle}"></audio>')
        start += length
    if not hosts:
        raise ValueError("at least one scene required")
    save(root/"index.motion.json", dict(duration=start, assertions=assertions))
    if bgm:
        hosts.append(f'<audio id="bgm" class="clip" data-start="0" data-duration="{start:g}" data-volume="0.65" '
                     f'data-fade-in="0.8" data-fade-out="1.8" data-track-index="2" src="{bgm}"></audio>')
    header = f"""<!doctype html>
<html lang="zh-CN" data-composition-variables='{schema(v)}'>
<head><meta charset="utf-8"><title>微信年度回顾</title>"""
    (root/"assets/renderer.js").write_text(film_renderer(),encoding="utf-8")
    (root/"assets/film.js").write_text(animation_script(),encoding="utf-8")
    shutil.copyfile(Path(__file__).with_name("film.css"), root/"assets/film.css")
    index = header + f"""
<link rel="stylesheet" href="assets/film.css">
<script src="assets/film.js"></script>
<script src="https://cdn.jsdelivr.net/npm/gsap@3/dist/gsap.min.js"></script>
<style>body{{margin:0}}#root{{position:absolute;inset:0}}</style></head>
<body><div id="root" data-composition-id="root" data-width="1080" data-height="1920" data-start="0" data-duration="{start:g}">
""" + "\n".join(hosts) + """
</div><script>
window.__timelines = window.__timelines || {};
window.__timelines["root"] = gsap.timeline({paused:true});
</script></body></html>
"""
    cover = max(i for i,(name,_) in enumerate(scenes) if v["show_"+name.replace("-", "_")])
    card = artwork(d,v,cover)
    poster = header + f"""
<script src="assets/renderer.js"></script>
<style>body{{margin:0}}</style></head>
<body><div id="root" data-composition-id="root" data-width="1080" data-height="1440" data-start="0" data-duration="1" data-no-timeline>
{card}</div></body></html>
"""
    # The snapshot server treats the entry HTML's directory as its document root.
    (root/"poster/assets/stickers").mkdir(parents=True, exist_ok=True)
    shutil.copyfile(root/"assets/renderer.js", root/"poster/assets/renderer.js")
    for sticker in d.get("stickers", []):
        shutil.copyfile(root/sticker["src"], root/"poster"/sticker["src"])
    (root/"poster/poster-3x4.html").write_text(poster,encoding="utf-8")
    (root/"index.html").write_text(index,encoding="utf-8")
    (root/"edit-guide.md").write_text(f"""# 微信年度回顾 · {d['year']}

在工程目录运行 `npx hyperframes preview`。通过下列命令调整文字和图片。
在技能目录用 `python3 scripts/build_hyperframes_project.py --out-dir 工程目录` 加下列参数持久化修改。
命令读取 index.html 的变量默认值并重建动画和静态封面。直接修改的分镜文件会被覆盖。

- `--theme dark` 切换为深色模式。
- `--set-var page_sound=true` 在每幕开头播放轻微翻页声。设为 false 可关闭。有配乐时不加翻页声。
- `--set-var closing=明年继续聊` 改结语。用 show_ 加幕名（连字符换成下划线）设为 false 删幕并重排时间。
- 个人片用 `--swap-sticker slot=2 candidate=7` 换图，候选 0 清空。群片默认载入本机提取的真实群名与群友昵称，对外公开分享时加 `--anonymous` 一键清除全部真名；用 `--set-var show_group5_pairs=false` 跳过接话搭档。
- `npx hyperframes snapshot --at {start-.1:g} --no-end --output cover`
- `npx hyperframes snapshot poster/poster-3x4.html --at 0 --no-end --output poster`

发布前人工复查图片、署名与文案。仅分享核准的成片和封面。
""",encoding="utf-8")


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--review", type=Path)
    p.add_argument("--out-dir", type=Path, required=True)
    p.add_argument("--copy-json", type=Path)
    p.add_argument("--names", type=Path)
    p.add_argument("--anonymous", action="store_true")
    p.add_argument("--owner-edition", action="store_true")
    p.add_argument("--mode", choices=("personal","group","owner"))
    p.add_argument("--theme", choices=THEMES)
    p.add_argument("--bgm", type=Path)
    p.add_argument("--swap-sticker", nargs=2)
    p.add_argument("--set-var", action="append", default=[])
    args = p.parse_args()
    root = args.out_dir
    if args.review:
        if root.exists() and any(root.iterdir()):
            p.error("use a fresh directory or omit --review for edits")
        for folder in ("data","assets/stickers","compositions"):
            (root/folder).mkdir(parents=True,exist_ok=True)
        d = clean(args.review,root)
        save(root/"data/review.json",d)
        v = dict(defaults(d), page_sound=False)
    else:
        d = clean(root/"data/review.json", asset_root=root)
        save(root/"data/review.json",d)
        index = (root/"index.html").read_text(encoding="utf-8")
        fields = re.search(r"data-composition-variables='([^']*)'",index)
        previous = {f["id"]: f["default"] for f in json.loads(unescape(fields[1]))}
        v = dict(defaults(d), page_sound=False)
        for key, default in v.items():
            if key in previous and key != "safety" and not key.startswith("sticker_"):
                val = previous[key]
                if type(val) is not type(default) or (isinstance(val,str) and not valid_copy(val)):
                    p.error("invalid stored value")
                v[key] = val
        for slot in range(1, 6) if d["mode"] in ("personal", "owner") else []:
            src = previous.get(f"sticker_{slot}_src")
            candidate = next((i for i,s in enumerate(d["stickers"],1) if s["src"] == src),0)
            swap(v,d,slot,candidate)
    configure(p,args,d,v)
    bgm = next((s.relative_to(root).as_posix() for s in (root/"assets").glob("bgm.*")),None)
    if args.bgm:
        ext = args.bgm.suffix.lower()
        if ext not in (".mp3",".wav",".m4a",".aac",".ogg",".flac"):
            p.error("unsupported audio")
        bgm = "assets/bgm"+ext
        shutil.copyfile(args.bgm,root/bgm)
    generate(root,d,v,bgm)


if __name__ == "__main__":
    main()
