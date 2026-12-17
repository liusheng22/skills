"""Render a self-contained offline directory from one wxkit chat export."""
import argparse
from datetime import datetime
from html import escape
import json
from pathlib import Path
import shutil
import sqlite3
from string import Template
import tempfile

from chat_io import media_file, output_path, records, run, sha256

TEMPLATES = Path(__file__).resolve().parents[1] / "assets/templates/chat"
MEDIA = {"image": {".jpg", ".jpeg", ".webp", ".gif", ".png", ".bmp", ".heic"},
         "video": {".mp4", ".mov", ".webm"}, "voice": {".wav", ".mp3", ".silk", ".amr", ".ogg", ".bin"}}


def attachment(source, target, media):
    if not media:
        return "", 0
    if media.get("status") == "available":
        file = media_file(source, media)
        ext = file.suffix.lower()
        kind = media.get("type")
        if file.is_file() and ext in MEDIA.get(kind, ()):
            folder = target / "assets"
            folder.mkdir(exist_ok=True)
            dest = folder / (sha256(file) + ext)
            if not dest.exists():
                shutil.copyfile(file, dest)
            url = "assets/" + dest.name
            if kind == "image":
                label = "缩略图" if media.get("is_thumbnail") else "图片"
                return f'<a href="{url}"><img src="{url}" alt="{label}" loading="lazy"></a>', 0
            if ext in (".silk", ".amr", ".bin"):
                return f'<a href="{url}" download>下载语音</a>', 0
            tag = "video" if kind == "video" else "audio"
            return f'<{tag} controls preload="none" src="{url}"></{tag}>', 0
    return '<small>媒体不可用</small>', 1


def render(args, target, db):
    source = args.source.resolve(strict=True)
    template = Template((TEMPLATES / (args.template + ".html")).read_text(encoding="utf-8"))
    styles = (TEMPLATES / "chat.css").read_text(encoding="utf-8")
    # Late arrivals can precede the first page. Sort on disk and keep only one page in memory.
    db.execute("CREATE TABLE items(t INTEGER, seq INTEGER, n INTEGER, stamp TEXT, sender TEXT, own INTEGER, body TEXT, media TEXT)")
    count = 0
    title = "聊天记录"
    for count, row in enumerate(records(source), 1):
        if count == 1:
            title = row.get("chat_name") or title
        stamp = (datetime.fromisoformat(row["timestamp"].replace("Z", "+00:00"))
                 if row.get("timestamp") else datetime.fromtimestamp(row["create_time"]))
        sender = row.get("sender_name") or ("本人" if row.get("is_self") else "未知成员")
        db.execute("INSERT INTO items VALUES (?,?,?,?,?,?,?,?)",
                   (row["create_time"], row.get("sort_seq") or 0, count,
                    stamp.isoformat(" ", timespec="seconds")[:19], sender, bool(row.get("is_self")),
                    row["content"], json.dumps(row["media"]) if row.get("media") else None))
    db.commit()
    pages = []
    batch = []
    month = last_day = ""
    missing = 0

    def flush(has_next):
        i = len(pages) + 1
        links = ['<a href="index.html">目录</a>']
        if i > 1:
            links.insert(0, f'<a href="p{i-1}.html">← 上一页</a>')
        if has_next:
            links.append(f'<a href="p{i+1}.html">下一页 →</a>')
        path = f"p{i}.html"
        label = f"{start} — {end}"
        page = template.substitute(title=escape(title), style=styles, period=label,
                                   stats=f"第 {i} 页 · {len(batch):,} 条", nav="".join(links),
                                   body="".join(batch), mode="reading")
        (target / path).write_text(page, encoding="utf-8")
        pages.append((month, path, label, len(batch)))
        batch.clear()

    for stamp, name, own, text, media in db.execute("SELECT stamp,sender,own,body,media FROM items ORDER BY t,seq,n"):
        day = stamp[:10]
        if batch and (len(batch) >= args.page_size or day[:7] != month):
            flush(True)
        if not batch:
            start, month, last_day = day, day[:7], ""
        end = day
        divider = f'<h2>{day}</h2>' if day != last_day else ""
        last_day = day
        extra, unavailable = attachment(source, target, json.loads(media) if media else None)
        missing += unavailable
        side = "self" if own else "peer"
        batch.append(f'{divider}<article class="{side}"><header><b>{escape(name)}</b>'
                     f'<time>{stamp[11:]}</time></header><div class="message">{escape(text)}{extra}</div></article>')
    if batch:
        flush(False)
    contents = []
    previous = ""
    for i, (month, path, label, size) in enumerate(pages, 1):
        if month != previous:
            contents.append(f"<h2>{month}</h2>")
            previous = month
        contents.append(f'<a class="volume" href="{path}"><b>{i:02}</b><span>{label}</span><small>{size:,} 条 →</small></a>')
    index = template.substitute(title=escape(title), style=styles, period="聊天目录",
                                stats=f"{count:,} 条 · {len(pages)} 页", mode="contents",
                                nav='<a href="p1.html">开始阅读 →</a>' if pages else "",
                                body="".join(contents) or "<p>没有消息</p>")
    (target / "index.html").write_text(index, encoding="utf-8")
    return {"rows": count, "pages": len(pages), "media_unavailable": missing}


def main():
    parser = argparse.ArgumentParser(description="将一个会话的 JSONL 按月分页为离线网页")
    parser.add_argument("source", type=Path)
    parser.add_argument("--out", type=Path, required=True, help="新目录")
    parser.add_argument("--template", choices=("bubble", "timeline"), default="bubble")
    parser.add_argument("--page-size", type=int, default=500)
    args = parser.parse_args()
    if not 1 <= args.page_size <= 5000:
        parser.error("每页条数应在 1 到 5000 之间")
    out = output_path(args.out)
    with tempfile.TemporaryDirectory(dir=out.parent) as temp:
        stage = Path(temp) / "pages"
        stage.mkdir()
        db = sqlite3.connect(Path(temp) / "sort.db")
        try:
            db.execute("PRAGMA temp_store=FILE")
            result = render(args, stage, db)
        finally:
            db.close()
        stage.rename(out)
    return {**result, "index": str(out / "index.html")}


if __name__ == "__main__":
    run(main)
