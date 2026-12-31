"""Chapter order, durations and shared renderer for the web and HyperFrames."""
import json
from pathlib import Path

HERE = Path(__file__).parent
PERSONAL = [("act1-cover", 4), ("act2-reply", 5), ("act3-clock", 5), ("act4-social", 5),
            ("act5-media", 5), ("act6-lexicon", 5), ("act7-stickers", 6), ("act8-pass", 5)]
GROUP = [(f"group{i}-{slug}", 5) for i, slug in enumerate(
    ("cover", "pulse", "awards", "honors", "pairs", "echo", "media", "pass"), 1)]
GROUP_OWNER = ("group-owner", 5)
OWNER = [(f"owner{i}-{slug}", 5) for i, slug in enumerate(
    ("cover", "echo", "clock", "quirks", "circle", "arsenal", "pass"), 1)]
TITLES = {
    "personal": "聊了多少 回复速度 聊天作息 私聊与群聊 都发了什么 常用短句 年度斗图 年度名片".split(),
    "group": "这一群人 摸鱼与刷屏 发言榜 特别榜单 接话搭档 复读与热词 都发了什么 群聊名片".split(),
    "owner": "群主驾到 权威与翻车 水群与守门 说话怪癖 群主关系网 神图与口头禅 群主述职卡".split(),
}


def scenes_for(data):
    if data["mode"] == "personal":
        return list(PERSONAL), list(TITLES["personal"])
    if data["mode"] == "owner":
        return list(OWNER), list(TITLES["owner"])
    scenes, titles = list(GROUP), list(TITLES["group"])
    if data.get("group_owner"):
        scenes.insert(3, GROUP_OWNER)
        titles.insert(3, "群主考勤")
    return scenes, titles


def shared_script():
    return "\n".join((HERE / name).read_text(encoding="utf-8")
                     for name in ("faces.js", "model.js", "poster.js")) + "\n"


def payload_json(data, values, images, variants):
    scenes, titles = scenes_for(data)
    chapters = [dict(title=title, slug=name.split("-")[1], enabled=values["show_"+name.replace("-", "_")])
                for title, (name, _) in zip(titles, scenes)]
    payload = dict(data=data, values=values, images=images, variants=variants, chapters=chapters)
    return json.dumps(payload, ensure_ascii=False, separators=(",", ":")).replace("<", r"\u003c")


def film_renderer():
    return ("window.paintReview = function(payload, surface, index, aspect) {\n" + shared_script() + """
    ratio=aspect;
    const paint=()=>drawPoster(index,surface);
    paint();
    for(const {id} of visible()){
        const im=images[id];
        if(!im.complete) im.addEventListener('load',paint,{once:true});
    }
};
""")


def local_payload(data, values):
    images = {s["src"]: s["src"] for s in data.get("stickers", [])}
    return payload_json(data, values, images, [])


def artwork(data, values, index):
    preload = "".join(f'<img hidden src="{values[f"sticker_{slot}_src"]}" alt="">'
                      for slot in range(1, 6) if values.get(f"sticker_{slot}_src"))
    return f"""{preload}<canvas class="sheet-poster" width="1080" height="1440" style="display:block"></canvas>
<script>
window.paintReview({local_payload(data, values)}, document.querySelector('.sheet-poster'), {index}, 1);
</script>"""


def animation_script():
    shared = "\n".join((HERE / filename).read_text(encoding="utf-8")
                       for filename in ("faces.js", "model.js", "film.js"))
    return 'window.mountReviewFilm = function(payload, stage, index, name, duration, tl) {\n' + shared + '\n};\n'


def html_scene(name, index, data, values, duration):
    # Declare animated files in HTML so HyperFrames can seek them during rendering.
    media = ""
    if name in ("act7-stickers", "act8-pass", "owner6-arsenal"):
        for slot in range(1, 4 if name == "owner6-arsenal" else 6):
            src = values.get(f"sticker_{slot}_src")
            if src:
                still = src[:-4] + "-still.gif" if src.endswith(".gif") else src
                if index == 7:
                    media += f'<img id="{name}-image-{slot}" src="{still}" alt="">'
                else:
                    media += f'<img id="{name}-image-{slot}" src="{src}" width="238" height="238" alt="">'
                    if name == "act7-stickers":
                        media += f'<img id="{name}-preview-{slot}" src="{still}" alt="">'
    return f"""<template>
<div id="root" data-composition-id="{name}" data-width="1080" data-height="1920">
<style>#root {{ position: absolute; inset: 0; overflow: hidden; }}</style>
<div id="{name}-stage">{media}</div>
<script>
(() => {{
    const tl = gsap.timeline({{ paused: true }});
    const stage = document.getElementById("{name}-stage");
    window.mountReviewFilm({local_payload(data, values)}, stage, {index}, "{name}", {duration}, tl);
    window.__timelines["{name}"] = tl;
}})();
</script>
</div>
</template>
"""
