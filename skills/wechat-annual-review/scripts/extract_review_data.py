"""Build a small public projection. Never serialize an input record."""
import argparse
import base64
import binascii
import json
import re
import subprocess
import tempfile
from calendar import isleap
from datetime import date, timedelta
from pathlib import Path

LIMIT = 16 * 1024 * 1024
WORDS = ("哈哈哈 好的 明天 没事 等一下 收到 确实 笑死 可以 加油 谢谢 好呀 "
         "早安 晚安 在路上 没问题 马上 好耶 对对对 离谱 绝了 救命 辛苦啦 "
         "太好了 先吃饭 真的 了解 再说 稍等 早点睡").split()
EMOJI = set("微笑 呲牙 偷笑 破涕为笑 捂脸 让我看看 苦涩 裂开 旺柴 吃瓜 "
            "抱拳 赞 强 玫瑰 爱心 烟花 庆祝 鼓掌 太阳 月亮 笑哭 机智 "
            "嘿哈 加油 拥抱 流泪 点赞 大笑 福 合十 OK 社会社会 666".split())
COUNTS = ("total_messages", "sent", "received", "active_days", "sent_chars",
          "late_night_sent_days", "sent_sticker_total", "received_chars", "unknown_sender",
          "longest_streak_days")


def number(value):
    return value if type(value) is int and 0 <= value < 10**12 else None


def image_info(data, *, gif_frame_ends=None):
    """Count complete image frames by container boundaries, rejecting metadata."""
    n = len(data)
    if not 12 <= n <= LIMIT:
        raise ValueError("invalid size")
    frames = 0
    if data[:6] in (b"GIF87a", b"GIF89a"):
        def palette(flags):
            return (6 << (flags & 7)) if flags & 128 else 0

        pos = 13 + palette(data[10])
        while pos < n:
            tag = data[pos]
            pos += 1
            if tag == 59 and frames and pos == n:
                return "gif", frames
            if tag == 44 and pos + 10 < n:
                pos += 10 + palette(data[pos + 8])
                if pos >= n or not data[pos]:
                    break
                frames += 1
            elif tag == 33 and pos < n:
                pos += 1
                if data[pos-1] == 255:
                    if data[pos:pos+14] != b"\x0bNETSCAPE2.0\x03\x01":
                        break
                elif data[pos-1] != 249 or data[pos:pos+1] != b"\x04":
                    break
            else:
                break
            while pos < n and data[pos]:
                pos += data[pos] + 1
            pos += 1
            if tag == 44 and gif_frame_ends is not None:
                gif_frame_ends.append(pos)
    elif data.startswith(b"\x89PNG\r\n\x1a\n"):
        pos, expected, pixels = 8, 0, 0
        while pos + 12 <= n:
            size = int.from_bytes(data[pos:pos+4], "big")
            chunk = data[pos+4:pos+8]
            end = pos + size + 12
            if end > n or binascii.crc32(data[pos+4:end-4]) != int.from_bytes(data[end-4:end], "big"):
                break
            if chunk not in b"IHDR PLTE tRNS IDAT acTL fcTL fdAT IEND sRGB gAMA cHRM pHYs".split():
                break
            if pos == 8 and (chunk != b"IHDR" or size != 13):
                break
            if chunk == b"acTL":
                expected = int.from_bytes(data[pos+8:pos+12], "big")
            if chunk == b"fcTL" and size == 26:
                frames += 1
            if chunk in (b"IDAT", b"fdAT") and size:
                pixels += 1
            if chunk == b"IEND" and end == n and frames == expected and pixels >= max(1, frames):
                return "png", max(1, frames)
            pos = end
    elif data[:4] == b"RIFF" and data[8:12] == b"WEBP" and int.from_bytes(data[4:8], "little") == n-8:
        pos = 12
        while pos + 8 <= n:
            size = int.from_bytes(data[pos+4:pos+8], "little")
            kind = data[pos:pos+4]
            if kind not in (b"VP8 ", b"VP8L", b"VP8X", b"ALPH", b"ANIM", b"ANMF"):
                break
            if kind == b"ANMF" and size > 24 and data[pos+24:pos+28] in (b"ALPH", b"VP8 ", b"VP8L"):
                frames += 1
            elif kind in (b"VP8 ", b"VP8L") and size > 4:
                frames += 1
            pos += 8 + size + size % 2
        if pos == n and frames:
            return "webp", frames
    elif data.startswith(b"\xff\xd8") and data.endswith(b"\xff\xd9"):
        pos, scan, shape = 2, False, False
        while pos + 3 < n and data[pos] == 255:
            marker = data[pos+1]
            if marker == 254 or 225 <= marker <= 239:
                break
            if marker == 224 and data[pos+4:pos+9] != b"JFIF\x00":
                break
            shape |= marker in (192, 193, 194)
            size = int.from_bytes(data[pos+2:pos+4], "big")
            if size < 2:
                break
            pos += 2 + size
            if marker == 218:
                scan = True
                while pos < n-1 and (data[pos] != 255 or data[pos+1] in (0, *range(208, 216))):
                    pos += 1
            if pos == n-2 and scan and shape:
                return "jpg", 1
    raise ValueError("unsupported or incomplete image")


def save(path, obj):
    path.write_text(json.dumps(obj, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def rows(items):
    return [x for x in items if isinstance(x, dict)] if isinstance(items, list) else []


TYPES = ("text voice image video emoji file link quote chat_history video_channel "
         "miniprogram red_packet transfer revoke").split()
BUCKETS = ("under_1m", "m1_to_5", "m5_to_30", "m30_to_4h")


def obj(value):
    return value if isinstance(value, dict) else {}


def decimal(value, maximum):
    return value if type(value) in (int, float) and 0 <= value <= maximum else None


def calendar_key(value, year, month=False):
    if not isinstance(value, str) or len(value) != (7 if month else 10):
        return None
    try:
        day = date.fromisoformat(value + ("-01" if month else ""))
    except ValueError:
        return None
    if day.year == year and day.isoformat().startswith(value):
        return value


def extreme(raw, field, year):
    value = raw.get(field)
    key = "month" if field == "peak_month" else "date"
    stamp = calendar_key(obj(value).get(key, value), year, key == "month")
    if stamp:
        return {key: stamp, "count": number(obj(value).get("count", obj(value).get("total")))}


def top_labels(items, limit):
    counts = {}
    for item in rows(items):
        label = item.get("emoji", item.get("label", item.get("text")))
        if isinstance(label, str) and label.strip("[]") in EMOJI and number(item.get("count")):
            counts[label.strip("[]")] = item["count"]
    return [dict(label=k, count=v) for k, v in sorted(counts.items(), key=lambda x: -x[1])[:limit]]


def valid_matrix(matrix):
    return (isinstance(matrix, list) and len(matrix) == 7 and all(
            isinstance(row, list) and len(row) == 24 and all(number(n) is not None for n in row)
            for row in matrix))


def averages(raw, year):
    matrix = raw.get("heatmap")
    if not valid_matrix(matrix):
        return None, None
    days = 365 + isleap(year)
    first = date(year, 1, 1).weekday()
    weekdays = sum((first + i) % 7 < 5 for i in range(days))
    return (sum(map(sum, matrix[:5])) / weekdays,
            sum(map(sum, matrix[5:])) / (days - weekdays))


def duality(raw, projected):
    # A ranking is not a population. Only explicit direction totals qualify.
    src = obj(raw.get("duality")) if projected else raw
    result = {"bidirectional_count": number(src.get("bidirectional_count"))}
    for direction in ("received", "sent"):
        a, b = (f"{scope}_{direction}_pct" for scope in ("group", "direct"))
        if projected:
            left, right = decimal(src.get(a), 100), decimal(src.get(b), 100)
            if left is None or right is None or abs(left + right - 100) > .001:
                left = right = None
        else:
            x, y = (number(obj(src.get(scope + "_messages")).get(
                direction, src.get(scope + "_" + direction))) for scope in ("group", "direct"))
            left = right = None
            if x is not None and y is not None and x + y:
                left = round(100 * x / (x + y), 4)
                right = round(100 - left, 4)
        result.update({a: left, b: right})
    return result if any(n is not None for n in result.values()) else None


def reply_data(raw, out, projected):
    for prefix in ("direct_self", "other"):
        key = prefix + "_reply_median_minutes"
        samples = number(raw.get(prefix + "_reply_sample_count"))
        out[key] = decimal(raw.get(key), 240) if samples is None or samples >= 2 else None
    source = obj(raw.get("reply_buckets"))
    if not projected:
        source = obj(source.get("direct_self"))
    counts = {k: number(source.get(k)) for k in BUCKETS}
    total = sum(counts.values()) if None not in counts.values() else 0
    samples = number(raw.get("direct_self_reply_sample_count"))
    out["reply_buckets"] = None
    if total >= 2 and (samples is None or samples == total):
        out["reply_buckets"] = {**counts, **{k + "_pct": round(100 * v / total, 4)
                                             for k, v in counts.items()}}


GROUP_WORDS = WORDS + ["+1", "牛"]
SPECIAL = "night_owl early_bird icebreaker voice_king media_king resource_king".split()
OWNER_TYPES = ("text", "emoji", "image", "voice", "video", "link", "file",
               "quote", "video_channel", "miniprogram")


def member(key):
    if isinstance(key, str) and re.fullmatch(r"M(?:0[1-9]|1[0-2])", key):
        return key


def clean_display_name(value, limit=24):
    if not isinstance(value, str):
        return None
    text = re.sub(r"[\x00-\x1f]+", " ", value).replace("<", "‹").replace(">", "›")
    text = " ".join(text.split())
    if not text or text == "未知" or re.search(r"wxid_|@chatroom|PRIVATE_", text, re.I):
        return None
    return text if len(text) <= limit else text[: limit - 1].rstrip() + "…"


def extract_group_names(raw, stream_names=None, *, mode="group"):
    stream = obj(stream_names)
    group_name = clean_display_name(raw.get("chat_name") or stream.get("group_name"))
    members = {}
    top_rows = [item for item in rows(raw.get("top_senders"))
                if number(item.get("count")) and item.get("sender_username") != ""]
    by_username = {}
    for item in top_rows:
        uid = item.get("sender_username") or item.get("sender")
        label = clean_display_name(item.get("group_display_name") or item.get("sender_name") or item.get("name"))
        if isinstance(uid, str) and uid and label:
            by_username[uid] = label
    if mode == "owner":
        if stream.get("owner_partner_uids"):
            raw_partners = obj(stream.get("owner_partners"))
            for uid, mid in stream["owner_partner_uids"].items():
                if member(mid):
                    label = clean_display_name(raw_partners.get(mid)) or by_username.get(uid)
                    if label:
                        members[mid] = label
        else:
            owner_src = obj(raw.get("group_owner")) if isinstance(raw.get("group_owner"), dict) else raw
            for i, item in enumerate(rows(owner_src.get("partners"))[:5], 1):
                mid = member(item.get("member_id")) or f"M{i:02}"
                label = clean_display_name(item.get("group_display_name") or item.get("display_name") or item.get("name"))
                if label:
                    members[mid] = label
            for key in ("top_quoter", "top_quoted_target"):
                q = obj(owner_src.get(key))
                mid = member(q.get("member_id"))
                label = clean_display_name(q.get("group_display_name") or q.get("display_name") or q.get("name"))
                if mid and label:
                    members[mid] = label
    elif stream.get("by_sender"):
        raw_members = obj(stream.get("members"))
        for uid, mid in stream["by_sender"].items():
            if member(mid):
                label = clean_display_name(raw_members.get(mid)) or by_username.get(uid)
                if label:
                    members[mid] = label
    else:
        ranked = sorted(
            top_rows,
            key=lambda x: (-x["count"], str(x.get("sender_username") or x.get("sender") or "")),
        )[:12]
        for i, item in enumerate(ranked, 1):
            label = clean_display_name(item.get("group_display_name") or item.get("sender_name") or item.get("name"))
            if label:
                members[f"M{i:02}"] = label
    result = {}
    if group_name:
        result["group_name"] = group_name
    if members:
        result["members"] = members
    owner = obj(raw.get("group_owner"))
    owner_mid = member(owner.get("member_id"))
    if not owner_mid and stream.get("by_sender") and isinstance(owner.get("username"), str):
        owner_mid = member(stream["by_sender"].get(owner["username"]))
    owner_name = ((members.get(owner_mid) if mode == "group" and owner_mid else None)
                  or clean_display_name(owner.get("display_name") or owner.get("name") or raw.get("owner_name")))
    if owner_name:
        result["owner_name"] = owner_name
    return result


def winner(value):
    item = obj(value)
    key, n = member(item.get("member_id")), number(item.get("count"))
    if key and n:
        return dict(member_id=key, count=n)


def work_stats(raw, projected):
    if projected:
        item = obj(raw.get("slacking"))
        pct = decimal(item.get("work_pct"), 100)
        day, hour = number(item.get("peak_weekday")), number(item.get("peak_hour"))
        if pct is None or day not in range(1, 6) or hour not in range(9, 18):
            return None
    else:
        matrix = raw.get("heatmap")
        if not valid_matrix(matrix):
            return None
        work = [(matrix[i][h], i + 1, h) for i in range(5) for h in range(9, 18)]
        n, day, hour = max(work, key=lambda x: x[0])
        if not n:
            return None
        pct = round(sum(x[0] for x in work) * 100 / sum(map(sum, matrix)), 4)
    return dict(work_pct=pct, peak_weekday=day, peak_hour=hour)


def group_projection(raw, out, projected):
    year, total = out["year"], out["total_messages"]
    media = out["by_type"]
    for k in ("chat_history", "transfer"):
        media.pop(k, None)
    if projected:
        # Accept earlier anonymous counts without accepting a supplied name.
        source = raw.get("awards")
        counts = []
        for i, item in enumerate(source[:5] if isinstance(source, list) else [], 1):
            if isinstance(item, dict) and item.get("member_id") != f"M{i:02}":
                raise ValueError("invalid ranking identifier")
            n = obj(item).get("count", item)
            if not number(n) or (counts and counts[-1] < n):
                raise ValueError("invalid ranking count")
            counts.append(n)
    else:
        counts = [item.get("count") for item in rows(raw.get("top_senders"))
                  if item.get("sender_username") != ""]
    counts = sorted((n for n in counts if number(n)), reverse=True)[:5]
    out["awards"] = [dict(member_id=f"M{i:02}", count=n) for i, n in enumerate(counts, 1)]
    out["top5_share"] = round(sum(counts)*100/total, 4) if 0 < sum(counts) <= total else None
    owner = obj(raw.get("group_owner"))
    owner_count = number(owner.get("count"))
    if owner_count is not None and owner_count <= total:
        owner_rank = number(owner.get("rank"))
        owner_rank = owner_rank if owner_rank and owner_count > 0 else None
        if projected:
            owner_mid = member(owner.get("member_id"))
            owner_share = decimal(owner.get("share"), 100)
            top_type = owner.get("top_type") if owner.get("top_type") in OWNER_TYPES else None
            top_type_count = number(owner.get("top_type_count")) if top_type else None
            if not top_type_count:
                top_type = top_type_count = None
        else:
            owner_mid = member(owner.get("member_id"))
            if not owner_mid and isinstance(owner.get("username"), str) and owner["username"]:
                ranked_rows = sorted(
                    (item for item in rows(raw.get("top_senders"))
                     if number(item.get("count")) and item.get("sender_username") != ""),
                    key=lambda x: (-x["count"], str(x.get("sender_username") or x.get("sender") or "")),
                )[:12]
                for idx, item in enumerate(ranked_rows, 1):
                    if (item.get("sender_username") or item.get("sender")) == owner["username"]:
                        owner_mid = f"M{idx:02}"
                        break
            owner_share = round(100 * owner_count / total, 4) if total else None
            top_type = owner.get("top_type") if owner.get("top_type") in OWNER_TYPES else None
            top_type_count = number(owner.get("top_type_count")) if top_type else None
            if not top_type or not top_type_count:
                top_type = top_type_count = None
                by_t = obj(owner.get("by_type"))
                valid_t = [(k, by_t[k]) for k in OWNER_TYPES if number(by_t.get(k))]
                if valid_t:
                    non_text = [(k, n) for k, n in valid_t if k != "text"]
                    best_nt = max(non_text, key=lambda x: x[1]) if non_text else None
                    if best_nt and owner_count and best_nt[1] * 10 >= owner_count:
                        top_type, top_type_count = best_nt
                    else:
                        top_type, top_type_count = max(valid_t, key=lambda x: x[1])
        days_in_year = 365 + isleap(year)
        o_days = number(owner.get("active_days"))
        if o_days is not None and o_days > days_in_year:
            o_days = None
        o_hour = number(owner.get("peak_hour"))
        if o_hour is not None and o_hour >= 24:
            o_hour = None
        o_partner = member(owner.get("top_partner_id"))
        o_partner_n = number(owner.get("top_partner_count"))
        if not o_partner or o_partner == owner_mid or not o_partner_n:
            o_partner = o_partner_n = None
        out["group_owner"] = dict(
            member_id=owner_mid,
            count=owner_count,
            rank=owner_rank,
            share=owner_share,
            active_days=o_days,
            peak_hour=o_hour,
            work_pct=decimal(owner.get("work_pct"), 100),
            top_type=top_type,
            top_type_count=top_type_count,
            icebreaker_count=number(owner.get("icebreaker_count")),
            quoted_count=number(owner.get("quoted_count")),
            red_packet_count=number(owner.get("red_packet_count")),
            top_partner_id=o_partner,
            top_partner_count=o_partner_n,
        )
    else:
        out["group_owner"] = None
    out["member_count"] = number(raw.get("member_count"))
    out["active_speakers"] = number(raw.get("active_speakers"))
    out["deep_group"] = raw.get("deep_group") is True
    out["slacking"] = work_stats(raw, projected)
    out["revoked"] = number(raw.get("revoked", raw.get("revoked_count", media.get("revoke"))))
    revoke_day = extreme(raw, "revoked_peak_day", year)
    out["revoked_peak_day"] = (revoke_day if revoke_day and revoke_day["count"]
                               and revoke_day["count"] <= (out["revoked"] or 0) else None)
    out["emoji"] = top_labels(raw.get("emoji" if projected else "top_emojis"), 3)
    hits = obj(raw.get("hits"))
    if projected or isinstance(raw.get("lexicon"), list):
        hits = {x["word"]: x.get("count") for x in rows(raw.get("lexicon")) if isinstance(x.get("word"), str)}
    out["lexicon"] = sorted([dict(word=w, count=hits[w]) for w in GROUP_WORDS if number(hits.get(w))],
                            key=lambda item: -item["count"])[:5]
    out["special_awards"] = {k: w for k in SPECIAL if (w := winner(obj(raw.get("special_awards")).get(k)))}
    out["most_quoted"] = winner(raw.get("most_quoted"))
    pairs = {}
    for p in rows(raw.get("pairs")):
        a, b, n = member(p.get("a_id")), member(p.get("b_id")), number(p.get("count"))
        if a and b and a != b and n:
            a, b = sorted((a, b))
            pairs[a, b] = dict(a_id=a, b_id=b, count=n)
    out["pairs"] = sorted(pairs.values(), key=lambda p: -p["count"])[:3]
    echo = obj(raw.get("echo"))
    events, streak = number(echo.get("events")), number(echo.get("max_streak"))
    out["echo"] = (dict(events=events, max_streak=streak) if events is not None and streak is not None
                   and ((events and streak >= 3) or events == streak == 0) else None)
    packet = obj(raw.get("red_packet"))
    n = number(packet.get("count", media.get("red_packet")))
    key, top = member(packet.get("top_sender_id")), number(packet.get("top_sender_count"))
    valid = key and top and n and top <= n
    out["red_packet"] = dict(count=n, top_sender_id=key if valid else None,
                             top_sender_count=top if valid else None) if n is not None else None
    silence = obj(raw.get("longest_silence"))
    hours = decimal(silence.get("hours"), 8784)
    out["longest_silence"] = (dict(hours=hours, breaker_id=member(silence.get("breaker_id")))
                              if hours else None)
    burst = obj(raw.get("burst_per_min"))
    day, clock, n = calendar_key(burst.get("date"), year), burst.get("time"), number(burst.get("count"))
    out["burst_per_min"] = None
    if day and n and isinstance(clock, str) and re.fullmatch(r"(?:[01]\d|2[0-3]):[0-5]\d", clock):
        out["burst_per_min"] = dict(date=day, time=clock, count=n)
    hot = {}
    for value in rows(raw.get("boil_days")):
        item = extreme({"day": value}, "day", year)
        if item and item["count"]:
            hour, n = number(value.get("peak_hour")), number(value.get("peak_hour_count"))
            valid = hour in range(24) and n and n <= item["count"]
            hot[item["date"]] = dict(**item, peak_hour=hour if valid else None, peak_hour_count=n if valid else None)
    if out["daily"] and sum(x["total"] for x in out["daily"]) == total:
        dates = {x["date"]: x["total"] for x in out["daily"]}
        calendar = ((date(year, 1, 1) + timedelta(days=i)).isoformat() for i in range(365 + isleap(year)))
        out["daily"] = [dict(date=k, total=dates.get(k, 0)) for k in calendar]
        for x in out["daily"]:
            if x["total"]:
                hot.setdefault(x["date"], dict(date=x["date"], count=x["total"], peak_hour=None, peak_hour_count=None))
    if not out["peak_month"] and total and sum(x["total"] for x in out["monthly"]) == total:
        best = max(out["monthly"], key=lambda x: x["total"])
        out["peak_month"] = dict(month=best["month"], count=best["total"])
    out["boil_days"] = sorted(hot.values(), key=lambda x: -x["count"])[:3]
    return out


def owner_projection(raw, year, tz, projected):
    days_in_year = 365 + isleap(year)
    if projected:
        src = raw
        total = number(src.get("total_messages"))
        group_total = number(src.get("group_total_messages"))
        group_active = number(src.get("group_active_days"))
    else:
        src = obj(raw.get("group_owner"))
        if not src:
            raise ValueError("missing group_owner data")
        total = number(src.get("count", src.get("total_messages")))
        group_total = number(raw.get("total_messages"))
        group_active = number(raw.get("active_days"))
    if total is None or (group_total is not None and total > group_total):
        raise ValueError("missing or invalid owner message count")
    active = number(src.get("active_days"))
    if active is not None and active > days_in_year:
        raise ValueError("invalid owner active days")
    hours = src.get("hourly")
    if not isinstance(hours, list) or len(hours) != 24 or any(number(h) is None for h in hours):
        hours = []
    media = obj(src.get("by_type"))
    by_type = {k: media[k] for k in TYPES if k not in ("chat_history", "transfer") and number(media.get(k)) is not None}
    group_monthly = {}
    if not projected:
        for item in rows(raw.get("monthly")):
            stamp = calendar_key(item.get("month"), year, True)
            if stamp and number(item.get("total")) is not None:
                group_monthly[stamp] = item["total"]
    monthly_entries = {}
    for item in rows(src.get("monthly")):
        stamp = calendar_key(item.get("month"), year, True)
        if stamp and number(item.get("total")) is not None:
            g_n = number(item.get("group_total")) if projected else group_monthly.get(stamp)
            monthly_entries[stamp] = dict(month=stamp, total=item["total"], group_total=g_n)
    monthly = [monthly_entries[k] for k in sorted(monthly_entries)]
    daily_entries = {}
    for item in rows(src.get("daily")):
        stamp = calendar_key(item.get("date"), year, False)
        if stamp and number(item.get("total")) is not None:
            daily_entries[stamp] = dict(date=stamp, total=item["total"])
    daily = [daily_entries[k] for k in sorted(daily_entries)]
    if daily and sum(x["total"] for x in daily) == total:
        dates = {x["date"]: x["total"] for x in daily}
        cal = ((date(year, 1, 1) + timedelta(days=i)).isoformat() for i in range(days_in_year))
        daily = [dict(date=k, total=dates.get(k, 0)) for k in cal]
    peak_day = extreme(src, "peak_day", year)
    if not peak_day and daily:
        busy = [x for x in daily if x["total"]]
        if busy:
            best = max(busy, key=lambda x: x["total"])
            peak_day = dict(date=best["date"], count=best["total"])
    peak_month = extreme(src, "peak_month", year)
    if not peak_month and monthly and total:
        best = max(monthly, key=lambda x: x["total"])
        if best["total"]:
            peak_month = dict(month=best["month"], count=best["total"])
    peak_hour = number(obj(src.get("peak_hour")).get("hour", src.get("peak_hour")))
    if peak_hour is None and any(hours):
        peak_hour = hours.index(max(hours))
    if peak_hour is not None and peak_hour >= 24:
        peak_hour = None
    night = obj(src.get("latest_night")).get("time", src.get("latest_night"))
    latest_night = (night[:5] if isinstance(night, str)
                    and re.fullmatch(r"(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?", night) else None)
    rank = number(src.get("owner_rank" if projected else "rank"))
    rank = rank if rank and total > 0 else None
    if projected:
        share = decimal(src.get("owner_share"), 100)
    else:
        share = round(100 * total / group_total, 4) if group_total else None
    samples = number(src.get("reply_sample_count"))
    reply_median = decimal(src.get("reply_median_minutes"), 240) if samples is None or samples >= 2 else None
    rb_src = obj(src.get("reply_buckets"))
    rb_counts = {k: number(rb_src.get(k)) for k in BUCKETS}
    rb_total = sum(rb_counts.values()) if None not in rb_counts.values() else 0
    reply_buckets = None
    if rb_total >= 2 and (samples is None or samples == rb_total):
        reply_buckets = {**rb_counts, **{k + "_pct": round(100 * v / rb_total, 4) for k, v in rb_counts.items()}}
    partners = []
    seen_p = set()
    for i, item in enumerate(rows(src.get("partners"))[:5], 1):
        mid = member(item.get("member_id")) if projected else (member(item.get("member_id")) or f"M{i:02}")
        cnt = number(item.get("count"))
        if mid and cnt and mid not in seen_p:
            seen_p.add(mid)
            partners.append(dict(member_id=mid, count=cnt))
    partners.sort(key=lambda x: -x["count"])
    hits = obj(src.get("hits"))
    if projected or isinstance(src.get("lexicon"), list):
        hits = {x["word"]: x.get("count") for x in rows(src.get("lexicon")) if isinstance(x.get("word"), str)}
    lexicon = sorted([dict(word=w, count=hits[w]) for w in GROUP_WORDS if number(hits.get(w))],
                     key=lambda item: -item["count"])[:5]
    abs_src = obj(src.get("longest_absence"))
    abs_days = number(abs_src.get("days"))
    abs_start = calendar_key(abs_src.get("start"), year)
    abs_end = calendar_key(abs_src.get("end"), year)
    longest_absence = (
        dict(days=abs_days, start=abs_start, end=abs_end, group_messages=number(abs_src.get("group_messages")))
        if abs_days and abs_days <= days_in_year and abs_start and abs_end else None
    )
    mono_src = obj(src.get("monologue"))
    mono_max = number(mono_src.get("max_streak"))
    mono_day = calendar_key(mono_src.get("date"), year)
    mono_time = mono_src.get("time")
    monologue = (
        dict(max_streak=mono_max, events=number(mono_src.get("events")) or 0,
             date=mono_day,
             time=mono_time if isinstance(mono_time, str) and re.fullmatch(r"(?:[01]\d|2[0-3]):[0-5]\d", mono_time) else None)
        if mono_max and mono_max >= 2 else None
    )
    lm_src = obj(src.get("longest_msg"))
    lm_chars = number(lm_src.get("chars"))
    lm_date = calendar_key(lm_src.get("date"), year)
    longest_msg = dict(chars=lm_chars, date=lm_date) if lm_chars else None
    return dict(
        mode="owner",
        year=year,
        tz=tz,
        total_messages=total,
        group_total_messages=group_total,
        group_active_days=group_active,
        member_count=number(raw.get("member_count")),
        active_speakers=number(raw.get("active_speakers")),
        owner_rank=rank,
        owner_share=share,
        sent_chars=number(src.get("sent_chars")),
        active_days=active,
        longest_streak_days=number(src.get("longest_streak_days")),
        longest_absence=longest_absence,
        peak_day=peak_day,
        peak_month=peak_month,
        hourly=hours,
        peak_hour=peak_hour,
        work_pct=decimal(src.get("work_pct"), 100),
        workday_avg=decimal(src.get("workday_avg"), 10**12),
        weekend_avg=decimal(src.get("weekend_avg"), 10**12),
        first_of_day_count=number(src.get("first_of_day_count")),
        last_of_day_count=number(src.get("last_of_day_count")),
        late_night_days=number(src.get("late_night_days")),
        latest_night=latest_night,
        monthly=monthly,
        daily=daily,
        by_type=by_type,
        reply_median_minutes=reply_median,
        reply_buckets=reply_buckets,
        ghosted_pct=decimal(src.get("ghosted_pct"), 100),
        icebreaker_count=number(src.get("icebreaker_count")),
        topic_killer_count=number(src.get("topic_killer_count")),
        monologue=monologue,
        avg_chars=decimal(src.get("avg_chars"), 10**6),
        group_avg_chars=decimal(src.get("group_avg_chars"), 10**6),
        longest_msg=longest_msg,
        short_msg_pct=decimal(src.get("short_msg_pct"), 100),
        ha_count=number(src.get("ha_count")),
        max_ha_run=number(src.get("max_ha_run")),
        question_count=number(src.get("question_count")),
        exclaim_count=number(src.get("exclaim_count")),
        echo_join_count=number(src.get("echo_join_count")),
        echo_start_count=number(src.get("echo_start_count")),
        quoted_count=number(src.get("quoted_count")),
        top_quoter=winner(src.get("top_quoter")),
        top_quoted_target=winner(src.get("top_quoted_target")),
        red_packet_count=number(src.get("red_packet_count", by_type.get("red_packet"))),
        group_red_packet_count=number(src.get("group_red_packet_count", obj(raw.get("by_type")).get("red_packet"))),
        partners=partners,
        lexicon=lexicon,
        emoji=top_labels(src.get("emoji" if projected else "top_emojis"), 3),
        stickers=[],
        deep_group=(raw.get("deep_group") is True),
    )


def project(raw, mode, year, tz, *, projected=False):
    if mode not in ("personal", "group", "owner") or type(year) is not int or not 1000 <= year <= 9999:
        raise ValueError("bad mode/year")
    if raw.get("year", year) != year or raw.get("tz", tz) != tz:
        raise ValueError("year or timezone mismatch")
    if not isinstance(tz, str) or not re.fullmatch(r"[+-](?:0\d|1\d|2[0-3]):[0-5]\d", tz):
        raise ValueError("expected ±HH:MM")
    if raw.get("skipped_shards") or raw.get("shard_errors"):
        raise ValueError("missing or partial report")
    if mode == "owner":
        return owner_projection(raw, year, tz, projected)
    total = number(raw.get("total_messages"))
    if total is None:
        raise ValueError("missing or partial report")
    days = 365 + isleap(year)
    active = number(raw.get("active_days"))
    if active is not None and active > days:
        raise ValueError("invalid active days")
    hours = raw.get("hourly")
    if not isinstance(hours, list) or len(hours) != 24 or any(number(h) is None for h in hours):
        hours = []
    media = obj(raw.get("by_type"))
    out = dict(mode=mode, year=year, tz=tz, total_messages=total, active_days=active,
               peak_day=extreme(raw, "peak_day", year), peak_month=extreme(raw, "peak_month", year),
               hourly=hours, by_type={k: media[k] for k in TYPES if number(media.get(k)) is not None})
    if mode == "personal":
        out["quietest_day"] = extreme(raw, "quietest_day", year)
    for key, field, month in (("monthly", "month", True), ("daily", "date", False)):
        entries = {}
        for item in rows(raw.get(key)):
            stamp = calendar_key(item.get(field), year, month)
            if stamp and number(item.get("total")) is not None:
                entry = {field: stamp, "total": item["total"]}
                if month and mode == "personal":
                    entry.update({k: number(item.get(k)) for k in ("sent", "received")})
                entries[stamp] = entry
        out[key] = [entries[k] for k in sorted(entries)]
    if out["daily"] and sum(i["total"] for i in out["daily"]) == total:
        busy = [i for i in out["daily"] if i["total"]]
        for key, fn in (("quietest_day", min), ("peak_day", max)):
            if busy and key in out and not out[key]:
                day = fn(busy, key=lambda i: i["total"])
                out[key] = dict(date=day["date"], count=day["total"])
    if mode == "group":
        return group_projection(raw, out, projected)
    out.update({k: number(raw.get(k)) for k in COUNTS})
    parts = [out[k] for k in ("sent", "received", "unknown_sender")]
    if None not in parts and sum(parts) != total:
        raise ValueError("message counts disagree")
    out["offline_days"] = days - active if active is not None else None
    peak = raw.get("peak_hour")
    hour = number(obj(peak).get("hour", peak))
    if hour is None and any(hours):
        hour = hours.index(max(hours))
    out["peak_hour"] = hour if hour is not None and hour < 24 else None
    night = raw.get("latest_sent_night")
    night = obj(night).get("time", night)
    out["latest_sent_night"] = None
    if isinstance(night, str) and re.fullmatch(r"(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?", night):
        out["latest_sent_night"] = night[:5]
    if projected:
        for k in ("workday_avg", "weekend_avg"):
            out[k] = decimal(raw.get(k), 10**12)
        pins = raw.get("pins")
        pins = pins[:5] if isinstance(pins, list) else []
        if any(decimal(p, 1) is None for p in pins):
            pins = []
        hits = {x["word"]: x.get("count") for x in rows(raw.get("lexicon")) if isinstance(x.get("word"), str)}
    else:
        out["workday_avg"], out["weekend_avg"] = averages(raw, year)
        counts = sorted((x["count"] for x in rows(raw.get("top_chats")) if number(x.get("count"))), reverse=True)
        pins = [n / total for n in counts[:5]] if total else []
        hits = obj(raw.get("hits"))
    out["pins"] = pins if sum(pins) <= 1.0000001 else []
    out["top5_share"] = sum(out["pins"]) if out["pins"] else None
    out["duality"] = duality(raw, projected)
    reply_data(raw, out, projected)
    out["lexicon"] = sorted([dict(word=w, count=hits[w]) for w in WORDS if number(hits.get(w))],
                            key=lambda item: -item["count"])[:5]
    out["top_emojis"] = top_labels(raw.get("top_emojis"), 5)
    out["stickers"] = []
    return out


def query(args, *flags):
    cmd = ["wxkit", *flags, "--json", "--no-interactive"]
    if args.wxid:
        cmd.extend(["--wxid", args.wxid])
    try:
        result = subprocess.run(cmd, capture_output=True, timeout=180, check=True)
        data = json.loads(result.stdout)
        if isinstance(data, dict) and not data.get("skipped_shards") and not data.get("shard_errors"):
            return data
    except (OSError, subprocess.SubprocessError, ValueError):
        pass
    return {}


def search_count(args, word, *, sender=None):
    cursor, total = None, 0
    seen = set()
    if getattr(args, "mode", None) == "owner":
        scope = ["--chat", args.chat, "--sender", sender] if sender else ["--chat", args.chat]
    elif getattr(args, "mode", None) == "group":
        scope = ["--chat", args.chat]
    else:
        scope = ["--sender", "@me"]
    while True:
        page = query(args, "messages", "search", word, "--type", "text", *scope,
                     "--since", f"{args.year}-01-01", "--until", f"{args.year}-12-31",
                     "--tz", args.tz, "--limit", "100", *(["--cursor", cursor] if cursor else []))
        if not isinstance(page.get("messages"), list) or page.get("truncated_by_bytes"):
            return None
        total += len(page["messages"])
        if page.get("has_more") is False:
            return total
        next_key = page.get("next_cursor")
        if not next_key or str(next_key) in seen or not page["messages"]:
            return None
        cursor = str(next_key)
        seen.add(cursor)


def live(args, stream_names=None):
    flags = ["--year", str(args.year), "--tz", args.tz, "--top", str(max(12, args.top_stickers))]
    if args.mode in ("group", "owner"):
        report = query(args, "report", *flags, "--chat", args.chat)
        if report and (args.count_words or args.deep_group):
            report["deep_group"] = True
        owner_uid = obj(report.get("group_owner")).get("username") if report else None
        if report and args.deep_group:
            from group_stream import export_stats
            stats = export_stats(args, GROUP_WORDS if args.count_words else (),
                                 report.get("total_messages"), names_out=stream_names,
                                 owner_username=owner_uid if isinstance(owner_uid, str) and owner_uid else None)
            if not stats:
                import sys
                print("Group stream unavailable or incomplete. Using report aggregates only.", file=sys.stderr)
            else:
                owner_extra = stats.pop("group_owner_extra", None)
                report.update(stats)
                if owner_extra and isinstance(report.get("group_owner"), dict):
                    report["group_owner"] = {**report["group_owner"], **owner_extra}
        elif report and args.count_words:
            if args.mode == "owner" and isinstance(owner_uid, str) and owner_uid:
                report["group_owner"]["hits"] = {w: search_count(args, w, sender=owner_uid) for w in GROUP_WORDS}
            else:
                report["hits"] = {w: search_count(args, w) for w in GROUP_WORDS}
        return report
    report = query(args, "report", *flags)
    if not report:
        return {}
    report["hits"] = {w: search_count(args, w) for w in WORDS} if args.count_words else {}
    return report


def originals(args, pool):
    keys = [s["md5"] for s in pool if re.fullmatch("[0-9a-fA-F]{32}", str(s.get("md5")))]
    if not keys:
        return {}
    with tempfile.TemporaryDirectory() as tmp:
        root = Path(tmp).resolve()
        response = query(args, "emoji", "extract", "--md5", ",".join(keys), "--out-dir",
                         str(root), "--max-bytes", str(args.max_sticker_bytes), *([] if args.offline else ["--download"]))
        result = {}
        for item in rows(response.get("items")):
            if item.get("md5") not in keys or not item.get("path") or item.get("error"):
                continue
            path = (root / item["path"]).resolve()
            if root in path.parents and path.is_file() and path.stat().st_size <= args.max_sticker_bytes:
                result[item["md5"]] = path.read_bytes()
        return result


def stickers(args, raw, out, *, source_key="top_sent_stickers"):
    src_obj = obj(raw.get("group_owner")) if args.mode == "owner" else raw
    pool = rows(src_obj.get(source_key))[:args.top_stickers]
    images = {} if args.fixture else originals(args, pool)
    sheet = ['<!doctype html><meta charset="utf-8"><title>候选表情</title><style>'
             'body{background:#191919;color:#ededed;font:18px system-ui;margin:5%}'
             'main{display:grid;gap:20px;grid-template-columns:repeat(auto-fit,minmax(180px,1fr))}'
             'figure{margin:0}img{width:100%;height:180px;object-fit:contain;border-radius:14px;background:#2c2c2c}'
             '</style><h1>候选表情</h1><main>']
    (args.out_dir / "assets/stickers").mkdir(parents=True)
    for s in pool:
        if not number(s.get("count")) or (args.fixture and not isinstance(s.get("data_uri"),str)):
            continue
        try:
            data = (base64.b64decode(s.get("data_uri", "").split(",")[-1], validate=True)
                    if args.fixture else images.get(s.get("md5"), b""))
            if len(data) > args.max_sticker_bytes:
                continue
            ext, frames = image_info(data)
        except ValueError:
            continue
        i = len(out["stickers"]) + 1
        src = f"assets/stickers/{i:02}.{ext}"
        (args.out_dir / src).write_bytes(data)
        out["stickers"].append(dict(src=src, count=s["count"], frames=frames))
        sheet.append(f'<figure><img src="{src}"><figcaption>候选 {i:02} · {s["count"]} 次 · '
                     f'{frames} 帧</figcaption></figure>')
    (args.out_dir / "stickers-contact-sheet.html").write_text("\n".join(sheet)+"</main>", encoding="utf-8")


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--mode", choices=("personal", "group", "owner"), default="personal")
    p.add_argument("--year", type=int)
    p.add_argument("--tz", default="+08:00")
    p.add_argument("--wxid")
    p.add_argument("--chat")
    p.add_argument("--offline", action="store_true")
    p.add_argument("--anonymous", action="store_true")
    p.add_argument("--deep-group", action="store_true")
    p.add_argument("--count-words", action="store_true")
    p.add_argument("--top-stickers", type=int, default=20, choices=range(21))
    p.add_argument("--max-sticker-bytes", type=int, default=1048576)
    p.add_argument("--fixture", type=Path)
    p.add_argument("--out-dir", type=Path, required=True)
    args = p.parse_args()
    if not 0 < args.max_sticker_bytes <= LIMIT:
        p.error("invalid sticker byte limit")
    if args.deep_group and args.mode not in ("group", "owner"):
        p.error("--deep-group requires --mode group or owner")
    if args.mode == "personal" and args.chat:
        p.error("--chat requires --mode group or owner")
    if args.year is not None and not 1000 <= args.year <= 9999:
        p.error("expected a four-digit year")
    if not args.fixture and (not args.year or (args.mode in ("group", "owner") and not args.chat)):
        p.error("supply --year and, for group/owner, --chat")
    if args.out_dir.exists() and any(args.out_dir.iterdir()):
        p.error("use a fresh output directory")
    stream_names = {}
    raw = json.loads(args.fixture.read_text(encoding="utf-8")) if args.fixture else live(args, stream_names)
    if not raw:
        p.error("no complete report returned")
    args.year = args.year or raw["year"]
    if not args.count_words and not (args.mode in ("group", "owner") and args.fixture):
        raw.pop("hits", None)
        raw.pop("lexicon", None)
        if isinstance(raw.get("group_owner"), dict):
            raw["group_owner"].pop("hits", None)
            raw["group_owner"].pop("lexicon", None)
    if args.fixture and args.deep_group and "messages" in raw:
        from group_stream import aggregate
        owner_uid = obj(raw.get("group_owner")).get("username")
        count, stats = aggregate(raw["messages"], args.year, args.tz,
                                 GROUP_WORDS if args.count_words else (), names_out=stream_names,
                                 owner_username=owner_uid if isinstance(owner_uid, str) and owner_uid else None)
        if count != raw.get("total_messages"):
            p.error("incomplete fixture")
        owner_extra = stats.pop("group_owner_extra", None)
        raw.update(stats)
        if owner_extra and isinstance(raw.get("group_owner"), dict):
            raw["group_owner"] = {**raw["group_owner"], **owner_extra}
    if args.mode == "group" and isinstance(raw.get("group_owner"), dict) and stream_names.get("by_sender"):
        owner_uid = raw["group_owner"].get("username")
        if isinstance(owner_uid, str) and owner_uid in stream_names["by_sender"]:
            raw["group_owner"] = {**raw["group_owner"], "member_id": stream_names["by_sender"][owner_uid]}
    if args.mode == "owner" and not isinstance(raw.get("group_owner"), dict):
        p.error("no group owner found for this chat")
    out = project(raw, args.mode, args.year, args.tz)
    args.out_dir.mkdir(parents=True, exist_ok=True)
    if args.mode == "personal":
        stickers(args, raw, out)
    elif args.mode == "owner":
        stickers(args, raw, out, source_key="top_stickers")
    save(args.out_dir / "review.json", out)
    if args.mode in ("group", "owner") and not args.anonymous:
        local_names = extract_group_names(raw, stream_names, mode=args.mode)
        if local_names:
            save(args.out_dir / "names.local.json", local_names)


if __name__ == "__main__":
    main()
