"""Second projection and explicit curator overrides shared by all outputs."""
import json
import re
from extract_review_data import LIMIT, clean_display_name, image_info, project, number
from frames import PERSONAL, GROUP, scenes_for

THEMES = ("light", "dark", "editorial-light", "nocturne-paper")
BADGE = "仅本机统计 · 未读正文 · 未上传"


def read(path):
    return json.loads(path.read_text(encoding="utf-8"))


def clean(path, root=None, images=None, asset_root=None):
    """Revalidate the public schema; only embed the bytes we actually checked."""
    obj = read(path)
    d = project(obj, obj["mode"], obj["year"], obj["tz"], projected=True)
    if d["mode"] == "group":
        return d
    for i, sticker in enumerate((obj.get("stickers") or [])[:20], 1):
        src = sticker["src"]
        if not isinstance(src, str) or not re.fullmatch(rf"assets/stickers/{i:02}\.(gif|png|webp|jpg)", src):
            raise ValueError("unsafe asset")
        base = asset_root or path.parent
        asset = base / src
        if (base.resolve() not in asset.resolve().parents or not number(sticker["count"])
                or asset.stat().st_size > LIMIT):
            raise ValueError("unsafe asset")
        data = asset.read_bytes()
        ext, frames = image_info(data)
        if not src.endswith("."+ext):
            raise ValueError("invalid extension")
        d["stickers"].append(dict(src=src, count=sticker["count"], frames=frames))
        if images is not None:
            images[src] = data
        if root:
            (root/src).write_bytes(data)
    return d


def swap(v, data, slot, candidate):
    if not 1 <= slot <= 5 or not 0 <= candidate <= len(data["stickers"]):
        raise ValueError("invalid slot or candidate")
    item = data["stickers"][candidate-1] if candidate else {"src":"", "count":""}
    v[f"sticker_{slot}_src"] = item["src"]
    v[f"sticker_{slot}_count"] = item["count"]


def member_slots(d):
    if d["mode"] == "owner":
        records = [*(d.get("partners") or []), d.get("top_quoter"), d.get("top_quoted_target")]
    else:
        records = [*d["awards"], *d["special_awards"].values(), *d["pairs"],
                   d["longest_silence"], d["most_quoted"], d["red_packet"], d.get("group_owner")]
    return sorted({int(value[1:])-1 for record in records if record
                   for key, value in record.items() if key.endswith("_id") and value})


def defaults(d):
    mode = d["mode"]
    group = mode == "group"
    owner = mode == "owner"
    v = dict(theme=THEMES[0], closing="", show_total=True, show_revoke=True)
    if group:
        v.update(anonymous=True, anonymous_members=True, group_name="某微信群",
                 safety=BADGE.replace("未读正文", "正文不留存") if d["deep_group"] else BADGE,
                 awards_title="发言榜", pulse_title="摸鱼与刷屏",
                 persona="", show_slacking=True, show_phrases=True, show_red_packet=False)
        for i, title in enumerate(("头号话痨", "全勤选手", "接话很快", "常来冒泡", "捧场王")[:len(d["awards"])]):
            v[f"title_{i}"] = title
        for i in member_slots(d):
            v[f"member_{i}"] = "神秘群友 " + chr(65 + i)
        if d.get("group_owner") and not d["group_owner"].get("member_id"):
            v["owner_name"] = "神秘群主"
    elif owner:
        v.update(anonymous=True, anonymous_members=True, group_name="某微信群", owner_name="神秘群主",
                 safety=BADGE.replace("未读正文", "正文不留存") if d["deep_group"] else BADGE,
                 persona="", show_late_night=True, show_phrases=True, show_red_packet=False)
        for i in member_slots(d):
            v[f"member_{i}"] = "神秘群友 " + chr(65 + i)
        for i in range(1, 6):
            swap(v, d, i, i if i <= len(d["stickers"]) else 0)
    else:
        v.update(keyword="", persona="", cover_tagline="", show_late_night=True,
                 show_phrases=True, show_red_packet=False)
        for i in range(1, 6):
            swap(v, d, i, i if i <= len(d["stickers"]) else 0)
    scenes, _ = scenes_for(d)
    for name, _ in scenes:
        v["show_"+name.replace("-", "_")] = True
    if group:
        v.update(show_group2_pulse=bool(any(d["hourly"]) or d["slacking"] or d["boil_days"]
                                        or d["peak_day"] or d["burst_per_min"] or d["longest_silence"]),
                 show_group3_awards=bool(d["awards"] or d.get("group_owner")), show_group4_honors=bool(d["special_awards"]),
                 show_group5_pairs=bool(d["pairs"]),
                 show_group6_echo=bool(d["echo"] or d["lexicon"] or d["emoji"]),
                 show_group7_media=bool(d["by_type"] or d["revoked"] is not None or d["most_quoted"] or d["red_packet"]))
        if "show_group_owner" in v:
            v["show_group_owner"] = False
    elif owner:
        v.update(show_owner2_echo=bool(d["reply_median_minutes"] is not None or d["reply_buckets"]
                                       or d["icebreaker_count"] is not None or d["topic_killer_count"] is not None
                                       or d["monologue"]),
                 show_owner3_clock=bool(any(d["hourly"]) or d["active_days"] is not None
                                        or d["peak_day"] or d["work_pct"] is not None),
                 show_owner4_quirks=bool(d["avg_chars"] is not None or d["longest_msg"]
                                         or d["ha_count"] or d["question_count"] or d["by_type"]),
                 show_owner5_circle=bool(d["partners"] or d["top_quoter"] or d["top_quoted_target"]
                                         or d["echo_join_count"]),
                 show_owner6_arsenal=bool(d["stickers"] or d["lexicon"] or d["emoji"] or d["red_packet_count"]))
    return v


def valid_copy(value):
    return isinstance(value,str) and len(value)<=24 and not re.search(
        r"wxid_|@chatroom|PRIVATE_|[<>\x00-\x1f]",value,re.I)


def load_names(path):
    raw = read(path)
    if not isinstance(raw, dict):
        raise ValueError("names JSON must be an object")
    result = {}
    group_name = clean_display_name(raw.get("group_name"))
    if group_name:
        result["group_name"] = group_name
    members = {}
    raw_members = raw.get("members")
    if isinstance(raw_members, dict):
        for key, value in raw_members.items():
            if isinstance(key, str) and re.fullmatch(r"M(?:0[1-9]|1[0-2])", key):
                label = clean_display_name(value)
                if label:
                    members[key] = label
    if members:
        result["members"] = members
    owner_name = clean_display_name(raw.get("owner_name"))
    if owner_name:
        result["owner_name"] = owner_name
    return result


def apply_names(d, v, names):
    if d["mode"] not in ("group", "owner") or not names:
        return
    if names.get("group_name"):
        v["group_name"] = names["group_name"]
        v["anonymous"] = False
    members = names.get("members") or {}
    owner = d.get("group_owner") or {}
    owner_mid = owner.get("member_id") if d["mode"] == "group" else None
    for i in member_slots(d):
        mid = f"M{i+1:02}"
        label = members.get(mid) or (names.get("owner_name") if owner_mid == mid else None)
        if label:
            v[f"member_{i}"] = label
            v["anonymous_members"] = False
    if "owner_name" in v and names.get("owner_name"):
        v["owner_name"] = names["owner_name"]
        v["anonymous_members"] = False


def configure(p,args,d,v):
    if args.mode and d["mode"]!=args.mode:
        p.error("mode mismatch")
    anonymous = getattr(args, "anonymous", False)
    names_arg = getattr(args, "names", None)
    if anonymous and names_arg:
        p.error("--anonymous cannot be combined with --names")
    if d["mode"] in ("group", "owner") and not anonymous:
        names_path = None
        if names_arg:
            if not names_arg.is_file():
                p.error("names file not found")
            names_path = names_arg
        elif getattr(args, "review", None):
            sibling = args.review.parent / "names.local.json"
            if sibling.is_file():
                names_path = sibling
        if names_path:
            try:
                apply_names(d, v, load_names(names_path))
            except (OSError, ValueError) as exc:
                p.error(str(exc))
    if getattr(args, "owner_edition", False):
        if d["mode"] != "group":
            p.error("--owner-edition requires group mode")
        if "show_group_owner" in v:
            v["show_group_owner"] = True
    changes = read(args.copy_json) if args.copy_json else {}
    if not isinstance(changes, dict):
        p.error("copy JSON must be an object")
    variants = changes.pop("variants", [])
    if variants:
        allowed = ({"awards_title","pulse_title","closing","persona"} if d["mode"]=="group" else
                   {"closing","persona"} if d["mode"]=="owner" else
                   {"keyword","persona","cover_tagline","closing"})
        if not isinstance(variants,list) or len(variants)!=3:
            p.error("expected three variants")
        for draft in variants:
            if not isinstance(draft,dict) or not draft or not set(draft)<=allowed:
                p.error("invalid variant keys")
            if not all(valid_copy(value) for value in draft.values()):
                p.error("invalid variant text")
        changes = {**variants[0],**changes}
    for pair in args.set_var:
        k,value = pair.split("=",1)
        changes[k] = {"true":True,"false":False}.get(value,value)
    if args.theme:
        changes["theme"] = args.theme
    for k,value in changes.items():
        if k not in v or k == "safety" or k.startswith("sticker_"):
            p.error("unknown or reserved key")
        if type(value) is not type(v[k]) or (isinstance(value,str) and not valid_copy(value)):
            p.error("invalid copy value")
        v[k] = value
    if v["theme"] not in THEMES:
        p.error("invalid theme")
    if args.swap_sticker:
        if d["mode"] not in ("personal", "owner"):
            p.error("stickers require personal or owner mode")
        options = dict(s.split("=",1) for s in args.swap_sticker)
        swap(v,d,int(options["slot"]),int(options["candidate"]))
    if d["mode"] in ("group", "owner"):
        if anonymous:
            v["anonymous"] = True
            v["anonymous_members"] = True
        if v["anonymous"]:
            v["group_name"] = "某微信群"
        if v["anonymous_members"]:
            for i in member_slots(d):
                v[f"member_{i}"] = "神秘群友 " + chr(65 + i)
            if "owner_name" in v:
                v["owner_name"] = "神秘群主"
    if not any(val for key, val in v.items() if key.startswith(("show_act", "show_group", "show_owner"))):
        p.error("no active pages")
    return variants
