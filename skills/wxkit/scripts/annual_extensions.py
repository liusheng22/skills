"""Optional annual summaries using existing read-only CLI queries.

Raw query rows stay in memory; the returned object contains only aggregates.
"""
from collections import Counter
from datetime import datetime, timedelta, timezone
import re


class QueryContractError(TypeError):
    """A caller integration error, not missing WeChat data."""


def number(value):
    return value if isinstance(value, int) and not isinstance(value, bool) and value >= 0 else None


def interaction_feed(row, self_user, start, stop, offset):
    """Reduce one CLI-associated notification list without retaining its content."""
    notices = row.get("comments")
    result = {"published_at": datetime.fromtimestamp(row["create_time"], offset).isoformat(),
              "likes": 0, "comments": 0, "people": {}, "invalid": 0,
              "missing": not isinstance(notices, list)}
    if result["missing"]:
        return result
    latest = {}
    for notice in notices:
        kind = notice.get("kind")
        if kind not in {"like", "comment"}:
            continue
        stamp, sender = number(notice.get("create_time")), notice.get("from_username")
        if stamp is None:
            result["invalid"] += 1
            continue
        if not start <= stamp < stop or sender == self_user:
            continue
        if stamp < row["create_time"] or not isinstance(sender, str) or not sender or number(notice.get("del_status")) is None:
            result["invalid"] += 1
            continue
        # One like per person/post. Exact duplicate comment notifications across
        # tables collapse by sender, timestamp, recipient and content, not local_id.
        key = (kind, sender) if kind == "like" else (kind, sender, stamp, notice.get("to_username"), notice.get("content"))
        order = (stamp, notice["del_status"] != 0, number(notice.get("local_id")) or 0)
        if key not in latest or order > latest[key][0]:
            latest[key] = (order, notice)
    for _, notice in latest.values():
        if notice["del_status"] != 0:
            continue
        key = "likes" if notice["kind"] == "like" else "comments"
        result[key] += 1
        person = result["people"].setdefault(notice["from_username"], {"likes": 0, "comments": 0, "name": ""})
        person[key] += 1
        name = notice.get("from_nickname")
        if isinstance(name, str) and name.strip():
            person["name"] = name.strip()
    return result


def interaction_summary(feeds, partial):
    people = {}
    for feed in feeds:
        for username, counts in feed["people"].items():
            person = people.setdefault(username, {"likes": 0, "comments": 0, "posts": 0, "name": ""})
            person["posts"] += 1
            for key in ("likes", "comments"):
                person[key] += counts[key]
            if counts["name"] and not person["name"]:
                person["name"] = counts["name"]
    # Labels identify a post within this report without embedding account/feed IDs.
    posts = [{"label": f"动态 {i + 1:02d}", "published_at": feed["published_at"],
              "likes": feed["likes"], "comments": feed["comments"]}
             for i, feed in enumerate(sorted(feeds, key=lambda f: f["published_at"]))]
    def leaders(key):
        highest = max((post[key] for post in posts), default=0)
        tied = [post for post in posts if highest > 0 and post[key] == highest]
        return {"count": highest, "tied_count": len(tied), "posts": tied[:3]}
    ranked = sorted(people.items(), key=lambda item: (-item[1]["posts"], -(item[1]["likes"] + item[1]["comments"]), item[0]))
    top = []
    for i, (_, person) in enumerate(ranked[:5]):
        rank = 1 + sum(p["posts"] > person["posts"] for p in people.values())
        top.append({**person, "alias": f"互动者 {i + 1:02d}", "rank": rank})
    missing = sum(feed["missing"] for feed in feeds)
    invalid = sum(feed["invalid"] for feed in feeds)
    status = "unavailable" if feeds and missing == len(feeds) else "partial" if partial or missing or invalid else "ok"
    return {"status": status, "scope": "selected_year_posts_and_notifications",
            "likes": sum(feed["likes"] for feed in feeds), "comments": sum(feed["comments"] for feed in feeds),
            "people_count": len(people), "posts_with_interactions": sum(bool(feed["people"]) for feed in feeds),
            "missing_posts": missing, "invalid_notifications": invalid,
            "most_liked": leaders("likes"), "most_commented": leaders("comments"), "top_people": top}


def collect(query, year, tz, sections, sns_user=None, page_size=200, max_pages=500, report=None, sns_interactions=False):
    """query(*args) returns decoded CLI JSON, never (data, stderr) or a process.

    QueryContractError stops generation; actual query failures remain unavailable.
    """
    selected = set(sections)
    if selected - {"voice", "sns", "favorites", "files"}:
        raise ValueError("未知年报扩展")
    if not re.fullmatch(r"[+-](?:0\d|1\d|2[0-3]):[0-5]\d", tz):
        raise ValueError("请使用固定时区偏移")
    if page_size < 1 or page_size > 500 or max_pages < 1:
        raise ValueError("分页上限无效")
    year = int(year)
    offset = timezone(timedelta(minutes=(int(tz[1:3]) * 60 + int(tz[4:])) * (-1 if tz[0] == "-" else 1)))
    start = datetime(year, 1, 1, tzinfo=offset)
    stop = datetime(year + 1, 1, 1, tzinfo=offset)
    bounds = ["--since", start.isoformat(), "--until", (stop - timedelta(seconds=1)).isoformat(), "--tz", tz]
    output = {"year": year, "tz": tz, "sections": {}}

    def query_json(*args):
        value = query(*args)
        expected = list if args[:2] == ("favorites", "list") else dict
        if not isinstance(value, expected):
            raise QueryContractError(
                f"年报采集回调 query() 返回格式错误：{' '.join(args[:2])} 需要 {expected.__name__}，"
                f"收到 {type(value).__name__}。必须直接返回 json.loads(stdout)；"
                "不要返回 (数据, stderr)、CompletedProcess 或 JSON 字符串。"
                "请修正生成脚本后重试，不能据此判断数据缺失。"
            )
        return value

    for section in sorted(selected):
        summary = {"status": "ok", "count": 0, "monthly": [0] * 12}
        if section == "sns" and not sns_user:
            output["sections"][section] = {"status": "unavailable", "reason": "self_user_required"}
            continue
        try:
            if section == "files":
                raw = query_json("extras", "files", *bounds, "--limit", "0", "--top", "20")
                count, sent, received, unknown = [number(raw.get(k)) for k in ("count", "sent", "received", "unknown_sender")]
                if None in (count, sent, received, unknown) or sent + received + unknown != count:
                    raise ValueError("文件总数不一致")
                # extras files counts file messages only; forwarded chat cards are separate.
                summary = {"status": "ok", "count": count, "sent": sent, "received": received,
                           "unknown_sender": unknown, "known_bytes": number(raw.get("known_total_bytes")),
                           "unknown_size_count": number(raw.get("unknown_size_count")),
                           "chat_history_cards": number(raw.get("chat_history_cards"))}
                types = Counter()
                for row in raw.get("by_ext", []):
                    ext = row.get("fileext", "")
                    label = ext.lower() if isinstance(ext, str) and re.fullmatch(r"[a-zA-Z0-9]{1,12}", ext) else "unknown"
                    if number(row.get("count")) is not None:
                        types[label] += row["count"]
                summary["types"] = dict(types)
                summary["types_listed"] = sum(types.values())
                summary["skipped_shards"] = len(raw.get("skipped_shards") or [])
                summary["decode_errors"] = number(raw.get("decode_error_count"))
                if summary["skipped_shards"] or summary["decode_errors"] != 0 or raw.get("truncated") or raw.get("truncated_by_bytes"):
                    summary["status"] = "partial"
                output["sections"][section] = summary
                continue

            seen, cursors, types, days = set(), set(), Counter(), set()
            interaction_feeds = []
            skipped_notifications = False
            cursor, page_offset = None, 0
            summary.update(sent=0, received=0, unknown_sender=0, invalid_rows=0, duplicate_rows=0,
                           skipped_shards=0, parse_errors=0, decode_errors=0)
            for page in range(max_pages):
                if section == "voice":
                    args = ["messages", "search", "--type", "voice", *bounds, "--limit", str(page_size)]
                    if cursor:
                        args += ["--cursor", cursor]
                    response = query_json(*args)
                    rows = response.get("messages")
                elif section == "sns":
                    response = query_json("sns", "list", "--user", sns_user, *bounds, "--limit", str(page_size), "--offset", str(page_offset), *(["--with-comments"] if sns_interactions else []))
                    rows = response.get("items")
                    skipped_notifications |= bool(response.get("cache_status", {}).get("skipped_notification_tables"))
                else:
                    response = query_json("favorites", "list", *bounds, "--limit", str(page_size), "--offset", str(page_offset))
                    rows = response
                if not isinstance(rows, list):
                    raise ValueError("分页返回结构无效")
                if isinstance(response, dict):
                    summary["skipped_shards"] = max(summary["skipped_shards"], len(response.get("skipped_shards") or []))
                    summary["parse_errors"] = max(summary["parse_errors"], number(response.get("cache_status", {}).get("xml_error_count")) or 0)
                    summary["decode_errors"] += number(response.get("decode_error_count")) or 0
                    if response.get("truncated_by_bytes") or response.get("truncated") or summary["skipped_shards"] or summary["parse_errors"]:
                        summary["status"] = "partial"
                new_rows = 0
                for row in rows:
                    if section == "voice":
                        server = row.get("server_id")
                        key = (row.get("chat_username"), "server", str(server)) if server not in (None, 0, "0", "") else (row.get("chat_username"), row.get("source_shard"), row.get("local_id"), row.get("create_time"))
                        valid = row.get("msg_type") == "voice" and bool(row.get("chat_username")) and (server not in (None, 0, "0", "") or row.get("local_id") is not None)
                    elif section == "sns":
                        key = row.get("feed_id")
                        valid = bool(key) and row.get("username") == sns_user
                    else:
                        key = row.get("local_id")
                        valid = key is not None
                    stamp = row.get("update_time" if section == "favorites" else "create_time")
                    if not valid or number(stamp) is None or not start.timestamp() <= stamp < stop.timestamp():
                        summary["invalid_rows"] += 1
                        continue
                    if key in seen:
                        summary["duplicate_rows"] += 1
                        continue
                    seen.add(key)
                    new_rows += 1
                    date = datetime.fromtimestamp(stamp, offset)
                    days.add(date.date())
                    summary["monthly"][date.month - 1] += 1
                    summary["count"] += 1
                    if section == "voice":
                        role = row.get("sender_role")
                        direction = "sent" if role == "self" else "received" if role == "other" else "unknown_sender"
                        summary[direction] += 1
                    elif section == "favorites":
                        kind = row.get("fav_type")
                        types[kind if kind in {"text", "image", "voice", "video", "location", "playlist", "file", "video_channel", "article", "link"} else "other"] += 1
                    else:
                        # Non-exclusive content counts: a post can have both text and media.
                        types["with_text"] += bool(row.get("text"))
                        types["with_media"] += bool(row.get("media"))
                        types["with_link"] += bool(row.get("link_url"))
                        if sns_interactions:
                            interaction_feeds.append(interaction_feed(row, sns_user, start.timestamp(), stop.timestamp(), offset))
                if section == "voice":
                    more = response.get("has_more")
                    if not isinstance(more, bool):
                        summary["status"] = "partial"
                        break
                    if not more:
                        break
                    cursor = response.get("next_cursor")
                    if not cursor or cursor in cursors or not new_rows:
                        summary["status"] = "partial"
                        break
                    cursors.add(cursor)
                else:
                    page_offset += len(rows)
                    if len(rows) < page_size:
                        break
                    if not new_rows:
                        summary["status"] = "partial"
                        break
            else:
                summary["status"] = "partial"
            if summary["invalid_rows"] or summary["duplicate_rows"] or summary["decode_errors"]:
                summary["status"] = "partial"
            summary["active_days"] = len(days)
            summary["types"] = dict(types)
            if section == "voice":
                summary["duration_seconds"] = None
            if section == "favorites":
                summary["time_basis"] = "update_time"
            if section == "sns":
                summary["scope"] = "self_cached"
                if sns_interactions:
                    summary["interactions"] = interaction_summary(interaction_feeds, skipped_notifications or summary["status"] == "partial")
            output["sections"][section] = summary
        except QueryContractError:
            raise
        except (RuntimeError, ValueError, TypeError, KeyError, AttributeError, OverflowError, OSError):
            # Do not expose CLI exceptions, paths, account IDs or row content in HTML.
            output["sections"][section] = {"status": "unavailable", "reason": "query_failed"}
    if report is not None:
        for key, kind in (("voice", "voice"), ("files", "file")):
            row = output["sections"].get(key)
            expected = number((report.get("by_type") or {}).get(kind))
            if row and row["status"] != "unavailable" and expected is not None and row["count"] != expected:
                row["status"] = "partial"
                row["report_count_mismatch"] = True
    return output
