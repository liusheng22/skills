"""Optional single-chat statistics. No message or sender identifiers leave this module."""
from collections import Counter, defaultdict, deque
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone, timedelta
import json
import os
import re
import subprocess
import tempfile

EMOJI_RE = re.compile(r"\[([^\[\]\n]{1,12})\]")


def moment(value, zone):
    if isinstance(value, str) and not value.isdigit():
        dt = datetime.fromisoformat(value.replace("Z", "+00:00"))
        return dt.astimezone(zone) if dt.tzinfo else dt.replace(tzinfo=zone)
    n = int(value)
    return datetime.fromtimestamp(n / 1000 if n > 10**11 else n, zone)


def aggregate(records, year, tz, words=(), *, names_out=None, owner_username=None):
    zone = timezone((1 if tz[0] == "+" else -1) *
                    timedelta(hours=int(tz[1:3]), minutes=int(tz[4:])))
    senders, revoked, replies, hits = (Counter() for _ in range(4))
    display_names, chat_name = {}, None
    owner_days, owner_hours, owner_types, owner_hits, owner_emojis = (
        Counter(), Counter(), Counter(), Counter(), Counter()
    )
    owner_nights, owner_response_secs = {}, []
    owner_work = owner_total = owner_chars = owner_wd_msgs = owner_we_msgs = 0
    owner_text_count = owner_short_text = owner_longest_chars = 0
    owner_longest_day = None
    owner_ha_count = owner_max_ha = owner_questions = owner_exclaims = 0
    group_text_count = group_text_chars = 0
    owner_last_time = None
    owner_turns = owner_ghosted = topic_killer = 0
    mono_run = mono_max = mono_events = 0
    mono_when = None
    day_first, day_last = {}, {}
    quoters_of_owner, owner_quoted_targets = Counter(), Counter()
    echo_join = echo_start = 0
    current, per_minute = None, 0
    identities_known = texts_known = True
    leaders, days = defaultdict(Counter), defaultdict(Counter)
    firsts, chain, distinct = set(), deque(), Counter()
    previous = prior = repeat = gap = breaker = last_time = None
    peak = events = longest = count = quotes = 0
    in_event = False
    for row in records:
        dt = moment(row.get("create_time", row.get("timestamp")), zone)
        if dt.year != year or (last_time and dt < last_time):
            raise ValueError("unexpected message order or year")
        last_time = dt
        count += 1
        room = row.get("chat_name")
        if isinstance(room, str) and room.strip():
            chat_name = room.strip()
        day, minute = dt.date().isoformat(), dt.strftime("%H:%M")
        days[day][dt.hour] += 1
        per_minute = per_minute + 1 if (day, minute) == current else 1
        current = (day, minute)
        if per_minute > peak:
            peak, when = per_minute, current
        kind = row.get("msg_type", row.get("type"))
        sender = row.get("sender_username") or row.get("sender_id") or row.get("sender")
        if kind in ("system", "revoke", 10000):
            sender = None
        elif not isinstance(sender, str) or not sender:
            identities_known = False
        if kind == "revoke":
            revoked[day] += 1
        if not isinstance(sender, str):
            sender = None
        if sender:
            senders[sender] += 1
            if day not in day_first:
                day_first[day] = sender
            day_last[day] = sender
            if previous and (dt - previous).total_seconds() >= 7200 and owner_username and prior == owner_username:
                topic_killer += 1
            if owner_username and sender == owner_username:
                owner_total += 1
                owner_days[day] += 1
                owner_hours[dt.hour] += 1
                if dt.weekday() < 5:
                    owner_wd_msgs += 1
                    if 9 <= dt.hour < 18:
                        owner_work += 1
                else:
                    owner_we_msgs += 1
                if dt.hour < 5:
                    clock = dt.strftime("%H:%M")
                    if clock > owner_nights.get(day, ""):
                        owner_nights[day] = clock
                if isinstance(kind, str) and kind:
                    owner_types[kind] += 1
                mono_run = mono_run + 1 if prior == owner_username else 1
                if mono_run == 5:
                    mono_events += 1
                if mono_run > mono_max:
                    mono_max = mono_run
                    mono_when = (day, minute)
                owner_last_time = dt
            elif owner_username and owner_last_time is not None:
                gap_sec = (dt - owner_last_time).total_seconds()
                owner_turns += 1
                if gap_sec > 1800:
                    owner_ghosted += 1
                if 0 <= gap_sec <= 14400:
                    owner_response_secs.append(gap_sec)
                owner_last_time = None
                mono_run = 0
            else:
                mono_run = 0
            label = row.get("group_display_name") or row.get("sender_name") or row.get("name")
            if isinstance(label, str) and label.strip():
                display_names[sender] = label.strip()
            if dt.hour < 6:
                leaders["night_owl"][sender] += 1
            if 6 <= dt.hour < 10 and day not in firsts:
                leaders["early_bird"][sender] += 1
                firsts.add(day)
            if previous:
                seconds = (dt - previous).total_seconds()
                if gap is None or seconds > gap:
                    gap, breaker = seconds, sender
                if seconds >= 7200:
                    leaders["icebreaker"][sender] += 1
                if seconds <= 180 and prior and prior != sender:
                    replies[prior, sender] += 1
            if kind in ("voice", 34):
                leaders["voice_king"][sender] += 1
            if kind in ("image", "emoji", 3, 47):
                leaders["media_king"][sender] += 1
            if kind in ("file", "link", "video_channel", "miniprogram"):
                leaders["resource_king"][sender] += 1
            if kind == "red_packet":
                leaders["packet"][sender] += 1
        if kind == "quote":
            quotes += 1
            quoted = row.get("quoted_sender_username") or row.get("quoted_sender_id")
            if isinstance(row.get("quote"), dict):
                quoted = quoted or row["quote"].get("sender_username")
            if isinstance(quoted, str) and quoted:
                leaders["quoted"][quoted] += 1
                if owner_username and sender:
                    if quoted == owner_username and sender != owner_username:
                        quoters_of_owner[sender] += 1
                    elif sender == owner_username and quoted != owner_username:
                        owner_quoted_targets[quoted] += 1

        text = row.get("content")
        if kind in ("text", 1) and not isinstance(text, str):
            texts_known = False
        word = text.strip() if sender and kind in ("text", 1) and isinstance(text, str) else ""
        if sender and kind in ("text", 1) and isinstance(text, str) and word:
            group_text_count += 1
            group_text_chars += len(word)
        if word in words:
            hits[word] += 1
            if owner_username and sender == owner_username:
                owner_hits[word] += 1
        if owner_username and sender == owner_username and kind in ("text", 1) and isinstance(text, str) and word:
            clen = len(word)
            owner_chars += clen
            owner_text_count += 1
            if clen <= 3:
                owner_short_text += 1
            if clen > owner_longest_chars:
                owner_longest_chars = clen
                owner_longest_day = day
            ha_run = 0
            for ch in word:
                if ch == "哈":
                    owner_ha_count += 1
                    ha_run += 1
                    if ha_run > owner_max_ha:
                        owner_max_ha = ha_run
                else:
                    ha_run = 0
            if "?" in word or "？" in word:
                owner_questions += 1
            if "!" in word or "！" in word:
                owner_exclaims += 1
            for tag in EMOJI_RE.findall(text):
                owner_emojis[tag] += 1
        if not word or len(word) > 12 or word != repeat:
            chain.clear()
            distinct.clear()
            in_event = False
        if 0 < len(word) <= 12:
            while chain and (dt - chain[0][0]).total_seconds() > 300:
                _, expired = chain.popleft()
                distinct[expired] -= 1
                if distinct[expired] == 0:
                    del distinct[expired]
            if not chain:
                in_event = False
            chain.append((dt, sender))
            distinct[sender] += 1
            if len(distinct) >= 3:
                if not in_event:
                    events += 1
                    in_event = True
                    if owner_username:
                        if chain[0][1] == owner_username:
                            echo_start += 1
                        if owner_username in distinct:
                            echo_join += 1
                elif owner_username and sender == owner_username and distinct[owner_username] == 1:
                    echo_join += 1
                longest = max(longest, len(chain))
            repeat = word
        else:
            repeat = None
        if sender:
            previous = dt
        prior = sender

    ranking = sorted(senders, key=lambda s: (-senders[s], s))[:12]
    ids = {s: f"M{i:02}" for i, s in enumerate(ranking, 1)}
    if isinstance(names_out, dict):
        if chat_name:
            names_out["group_name"] = chat_name
        if identities_known:
            names_out["members"] = {ids[s]: display_names[s] for s in ranking if display_names.get(s)}
            names_out["by_sender"] = {s: ids[s] for s in ranking}

    def winner(counter):
        if counter:
            key = min(counter, key=lambda s: (-counter[s], s))
            if key in ids:
                return dict(member_id=ids[key], count=counter[key])

    totals = {day: sum(h.values()) for day, h in days.items()}
    boil = []
    for day in sorted(totals, key=lambda x: -totals[x])[:3]:
        hour, n = days[day].most_common(1)[0]
        boil.append(dict(date=day, count=totals[day], peak_hour=hour, peak_hour_count=n))
    pairs = [dict(a_id=ids[a], b_id=ids[b], count=n + replies[b, a])
             for (a, b), n in replies.items() if a in ids and b in ids and ids[a] < ids[b] and replies[b, a]]
    special = {k: winner(c) for k, c in leaders.items() if k not in ("packet", "quoted")}
    # The entire stream is reconciled with the report before these aggregates are used.
    matrix = [[0] * 24 for _ in range(7)]
    months = Counter()
    for day, buckets in days.items():
        weekday = datetime.fromisoformat(day).weekday()
        for hour, n in buckets.items():
            matrix[weekday][hour] += n
            months[day[:7]] += n
    out = dict(deep_group=True, active_speakers=len(senders), active_days=len(days),
               heatmap=matrix, hourly=list(map(sum, zip(*matrix))),
               monthly=[dict(month=f"{year}-{m:02}", total=months[f"{year}-{m:02}"]) for m in range(1,13)],
               top_senders=[dict(count=senders[s]) for s in ranking],
               daily=[dict(date=k, total=n) for k, n in totals.items()],
               boil_days=boil, special_awards=special, hits=dict(hits),
               pairs=sorted(pairs, key=lambda p: -p["count"])[:3],
               echo=dict(events=events, max_streak=longest))
    if peak:
        out["burst_per_min"] = dict(count=peak, date=when[0], time=when[1])
    if not identities_known or not texts_known:
        out.pop("echo")
        out.pop("hits")
    if not identities_known:
        for key in ("active_speakers", "top_senders", "special_awards", "pairs"):
            out.pop(key)
    if identities_known and gap and gap >= 7200:
        out["longest_silence"] = dict(hours=round(gap / 3600, 2), breaker_id=ids.get(breaker))
    if revoked:
        day, n = revoked.most_common(1)[0]
        out.update(revoked=sum(revoked.values()), revoked_peak_day=dict(date=day, count=n))
    if identities_known and quotes and sum(leaders["quoted"].values()) == quotes:
        out["most_quoted"] = winner(leaders["quoted"])
    if identities_known and leaders["packet"]:
        top = winner(leaders["packet"]) or {}
        out["red_packet"] = dict(count=sum(leaders["packet"].values()),
                                 top_sender_id=top.get("member_id"), top_sender_count=top.get("count"))
    if identities_known and owner_username:
        if owner_last_time is not None:
            owner_turns += 1
            owner_ghosted += 1
        extra = dict(active_days=len(owner_days),
                     sent_chars=owner_chars,
                     late_night_days=len(owner_nights),
                     icebreaker_count=leaders["icebreaker"].get(owner_username, 0),
                     topic_killer_count=topic_killer,
                     red_packet_count=leaders["packet"].get(owner_username, 0),
                     group_red_packet_count=sum(leaders["packet"].values()),
                     first_of_day_count=sum(1 for u in day_first.values() if u == owner_username),
                     last_of_day_count=sum(1 for u in day_last.values() if u == owner_username),
                     ha_count=owner_ha_count,
                     max_ha_run=owner_max_ha,
                     question_count=owner_questions,
                     exclaim_count=owner_exclaims,
                     echo_join_count=echo_join,
                     echo_start_count=echo_start,
                     hourly=[owner_hours[h] for h in range(24)],
                     daily=[dict(date=k, total=n) for k, n in sorted(owner_days.items())],
                     top_emojis=[dict(emoji=k, count=v) for k, v in owner_emojis.most_common(5)])
        if owner_turns >= 5:
            extra["ghosted_pct"] = round(100 * owner_ghosted / owner_turns, 1)
        if mono_max >= 2 and mono_when:
            extra["monologue"] = dict(max_streak=mono_max, events=mono_events,
                                      date=mono_when[0], time=mono_when[1])
        if owner_text_count:
            extra["avg_chars"] = round(owner_chars / owner_text_count, 1)
            extra["short_msg_pct"] = round(100 * owner_short_text / owner_text_count, 1)
        if group_text_count:
            extra["group_avg_chars"] = round(group_text_chars / group_text_count, 1)
        if owner_longest_chars and owner_longest_day:
            extra["longest_msg"] = dict(chars=owner_longest_chars, date=owner_longest_day)
        # Compute longest absence between group's first and last active day
        if totals:
            first_d = datetime.fromisoformat(min(totals)).date()
            last_d = datetime.fromisoformat(max(totals)).date()
            cur = first_d
            run_s = None
            run_d = run_m = 0
            best_abs = (0, None, None, 0)
            while cur <= last_d:
                iso = cur.isoformat()
                if not owner_days.get(iso):
                    if run_s is None:
                        run_s = iso
                    run_d += 1
                    run_m += totals.get(iso, 0)
                    if run_d > best_abs[0] or (run_d == best_abs[0] and run_m > best_abs[3]):
                        best_abs = (run_d, run_s, iso, run_m)
                else:
                    run_s = None
                    run_d = run_m = 0
                cur += timedelta(days=1)
            if best_abs[0] >= 2:
                extra["longest_absence"] = dict(days=best_abs[0], start=best_abs[1],
                                                end=best_abs[2], group_messages=best_abs[3])
        # Workday / weekend daily averages across the calendar year
        cal_wd = sum((datetime(year, 1, 1).date() + timedelta(days=i)).weekday() < 5
                     for i in range((datetime(year + 1, 1, 1).date() - datetime(year, 1, 1).date()).days))
        cal_we = (datetime(year + 1, 1, 1).date() - datetime(year, 1, 1).date()).days - cal_wd
        if cal_wd:
            extra["workday_avg"] = round(owner_wd_msgs / cal_wd, 2)
        if cal_we:
            extra["weekend_avg"] = round(owner_we_msgs / cal_we, 2)
        o_months = Counter()
        for d_str, n in owner_days.items():
            o_months[d_str[:7]] += n
        extra["monthly"] = [dict(month=f"{year}-{m:02}", total=o_months[f"{year}-{m:02}"]) for m in range(1, 13)]
        if owner_days:
            best_d = min(owner_days, key=lambda d_str: (-owner_days[d_str], d_str))
            extra["peak_day"] = dict(date=best_d, count=owner_days[best_d])
            streak = longest_o = 0
            prev_day = None
            for d_str in sorted(owner_days):
                cur_day = datetime.fromisoformat(d_str).date()
                streak = streak + 1 if prev_day and (cur_day - prev_day).days == 1 else 1
                longest_o = max(longest_o, streak)
                prev_day = cur_day
            extra["longest_streak_days"] = longest_o
        if owner_nights:
            best_n = max(owner_nights.items(), key=lambda x: (x[1], x[0]))
            extra["latest_night"] = dict(date=best_n[0], time=best_n[1])
        if owner_hours:
            extra["peak_hour"] = min(owner_hours, key=lambda h: (-owner_hours[h], h))
        if owner_total:
            extra["work_pct"] = round(100 * owner_work / owner_total, 2)
        if owner_types:
            extra["by_type"] = dict(owner_types)
        if texts_known and owner_hits:
            extra["hits"] = dict(owner_hits)
        if quotes and sum(leaders["quoted"].values()) == quotes:
            extra["quoted_count"] = leaders["quoted"].get(owner_username, 0)
        if len(owner_response_secs) >= 2:
            owner_response_secs.sort()
            mid = len(owner_response_secs) // 2
            med_s = (owner_response_secs[mid] if len(owner_response_secs) % 2
                     else (owner_response_secs[mid - 1] + owner_response_secs[mid]) / 2)
            extra["reply_median_minutes"] = round(med_s / 60.0, 3)
            extra["reply_sample_count"] = len(owner_response_secs)
            extra["reply_buckets"] = dict(
                under_1m=sum(s < 60 for s in owner_response_secs),
                m1_to_5=sum(60 <= s < 300 for s in owner_response_secs),
                m5_to_30=sum(300 <= s < 1800 for s in owner_response_secs),
                m30_to_4h=sum(1800 <= s <= 14400 for s in owner_response_secs),
            )
        partner_scores = []
        all_partner_scores = []
        for (a, b), n in replies.items():
            if a == owner_username and b != owner_username and replies[b, a]:
                total_pair = n + replies[b, a]
                all_partner_scores.append((total_pair, b))
                if b in ids:
                    partner_scores.append((total_pair, ids[b]))
        if partner_scores:
            partner_scores.sort(key=lambda x: (-x[0], x[1]))
            extra["top_partner_count"], extra["top_partner_id"] = partner_scores[0]
        owner_member_uids = {}
        owner_member_names = {}
        def ensure_owner_slot(uid):
            if uid in owner_member_uids:
                return owner_member_uids[uid]
            if len(owner_member_uids) >= 12:
                return None
            slot = f"M{len(owner_member_uids) + 1:02}"
            owner_member_uids[uid] = slot
            if display_names.get(uid):
                owner_member_names[slot] = display_names[uid]
            return slot
        if all_partner_scores:
            all_partner_scores.sort(key=lambda x: (-x[0], x[1]))
            top5 = all_partner_scores[:5]
            extra["partners"] = [dict(member_id=ensure_owner_slot(u), count=n) for n, u in top5]
        if quoters_of_owner:
            u = min(quoters_of_owner, key=lambda x: (-quoters_of_owner[x], x))
            if (mid := ensure_owner_slot(u)):
                extra["top_quoter"] = dict(member_id=mid, count=quoters_of_owner[u])
        if owner_quoted_targets:
            u = min(owner_quoted_targets, key=lambda x: (-owner_quoted_targets[x], x))
            if (mid := ensure_owner_slot(u)):
                extra["top_quoted_target"] = dict(member_id=mid, count=owner_quoted_targets[u])
        if isinstance(names_out, dict) and owner_member_uids:
            names_out["owner_partners"] = owner_member_names
            names_out["owner_partner_uids"] = owner_member_uids
        out["group_owner_extra"] = extra
    return count, out


def export_stats(args, words, expected, *, names_out=None, owner_username=None):
    # A descriptor path cannot be replaced with a regular file in our work directory.
    if not os.path.isdir("/dev/fd"):
        return {}
    with tempfile.TemporaryDirectory() as folder, ThreadPoolExecutor(1) as executor:
        rd, wr = os.pipe()
        cmd = ["wxkit", "messages", "export", "--chat", args.chat, "--format", "jsonl",
               "--since", f"{args.year}-01-01", "--until", f"{args.year}-12-31",
               "--tz", args.tz, "--out", f"/dev/fd/{wr}", "--json", "--no-interactive"]
        if args.wxid:
            cmd += ["--wxid", args.wxid]

        def run():
            try:
                result = subprocess.run(cmd, cwd=folder, pass_fds=(wr,), capture_output=True,
                                        check=True, timeout=300)
                receipt = json.loads(result.stdout)
                return receipt[0] if isinstance(receipt, list) and len(receipt) == 1 else receipt
            finally:
                os.close(wr)

        try:
            stream_names = {} if isinstance(names_out, dict) else None
            with os.fdopen(rd, "rb") as stream:
                future = executor.submit(run)
                count, stats = aggregate((json.loads(line) for line in stream if line.strip()),
                                         args.year, args.tz, words, names_out=stream_names,
                                         owner_username=owner_username)
            receipt = future.result()
            if (isinstance(receipt, dict) and count == expected and count > 0
                    and not any(receipt.get(k) for k in ("shard_errors", "skipped_shards", "truncated", "error"))
                    and receipt.get("exported", receipt.get("count")) == count):
                if isinstance(names_out, dict) and stream_names:
                    names_out.update(stream_names)
                return stats
        except (ValueError, TypeError, OSError, OverflowError, AttributeError, subprocess.SubprocessError):
            pass
        return {}
