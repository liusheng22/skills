"""Create a separate allowlisted sharing copy. Never include original media."""
import argparse
import heapq
import json
from pathlib import Path
import re

from chat_io import output_path, records, run, write_new


PRIVATE = re.compile(r"(?i)https?://\S+|www\.\S+|(?<![\w.+-])[\w.+-]+@[\w.-]+|wxid_[\w-]+|\+?\d[\d ()-]{5,}\d[Xx]?")


def mask(text, terms):
    # Match both against the original so overlapping names and numbers stay hidden.
    if not terms:
        return PRIVATE.sub("[已遮盖]", text)
    parts = []
    end = 0
    for match in heapq.merge(PRIVATE.finditer(text), terms.finditer(text), key=lambda m: m.start()):
        if match.start() >= end:
            parts.extend((text[end:match.start()], "[已遮盖]"))
        end = max(end, match.end())
    return "".join(parts) + text[end:]


def main():
    parser = argparse.ArgumentParser(description="生成独立脱敏副本，默认移除正文和媒体")
    parser.add_argument("source", type=Path)
    parser.add_argument("--out", required=True, type=Path)
    parser.add_argument("--keep-text", action="store_true", help="保留过滤后的文本消息，分享前仍需人工复核")
    parser.add_argument("--mask", action="append", default=[], help="额外遮盖的字词，可重复")
    args = parser.parse_args()
    names = {}
    terms = set(filter(None, args.mask))
    if args.keep_text:
        for row in records(args.source):
            for field in ("chat_name", "chat_username", "sender_name", "sender_username", "group_display_name"):
                if row.get(field):
                    terms.add(row[field])
    pattern = re.compile("|".join(map(re.escape, sorted(terms, key=len, reverse=True)))) if terms else None
    count = 0

    def write(f):
        nonlocal count
        for count, row in enumerate(records(args.source), 1):
            key = row.get("sender_username") or row.get("sender_name")
            if key:
                names.setdefault(key, f"成员{len(names)+1:03}")
            name = "本人" if row.get("is_self") else names.get(key, "未知成员")
            text = "[内容已隐藏]"
            if args.keep_text and row.get("msg_type") == "text":
                text = mask(row["content"], pattern)
            clean = {"chat_name": "聊天记录", "sender_name": name, "is_self": name == "本人",
                     "content": text, "create_time": row["create_time"], "msg_type": "text"}
            f.write(json.dumps(clean, ensure_ascii=False) + "\n")

    write_new(output_path(args.out), write)
    return {"rows": count, "text_retained": args.keep_text, "media_retained": False}


if __name__ == "__main__":
    run(main)
