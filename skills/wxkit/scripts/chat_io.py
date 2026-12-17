"""Shared local-only I/O for the chat export scripts. Python 3.9+."""
import hashlib
import json
import os
from pathlib import Path


def output_path(path):
    target = Path(path).expanduser()
    resolved = target.resolve()
    if any(p.casefold() == "xwechat_files" for p in resolved.parts):
        raise ValueError("输出路径不能位于微信数据目录内")
    if target.is_symlink() or target.exists():
        raise ValueError("输出目标已存在，请另选路径")
    resolved.parent.mkdir(parents=True, exist_ok=True)
    return resolved


def records(path):
    with path.open(encoding="utf-8-sig") as f:
        for n, line in enumerate(f, 1):
            try:
                row = json.loads(line)
                if not isinstance(row, dict) or type(row.get("create_time")) is not int:
                    raise ValueError
                if not isinstance(row.get("content"), str):
                    raise ValueError
                for field in ("timestamp", "chat_name", "chat_username", "sender_name",
                              "sender_username", "group_display_name"):
                    if row.get(field) is not None and not isinstance(row[field], str):
                        raise ValueError
                media = row.get("media")
                if media is not None:
                    if not isinstance(media, dict) or not isinstance(media.get("status"), str):
                        raise ValueError
                    if media["status"] == "available" and (
                        not isinstance(media.get("relative_path"), str) or
                        not isinstance(media.get("type"), str)
                    ):
                        raise ValueError
            except ValueError:
                raise ValueError(f"第 {n} 行不是有效的聊天 JSONL") from None
            yield row


def sha256(path):
    digest = hashlib.sha256()
    with path.open("rb") as f:
        for block in iter(lambda: f.read(1024 * 1024), b""):
            digest.update(block)
    return digest.hexdigest()


def media_file(source, media):
    rel = Path(media["relative_path"])
    if (len(rel.parts) != 2 or rel.parts[0] != source.stem + "_assets"
            or rel.anchor or ".." in rel.parts or ":" in str(rel) or "\\" in rel.name):
        raise ValueError("媒体路径超出同名资源目录")
    path = source.parent / rel
    if path.is_symlink() or path.parent.is_symlink() or path.resolve().parent != path.parent:
        raise ValueError("媒体路径包含重定向")
    return path


def write_new(target, write):
    with target.open("x", encoding="utf-8", newline="\n") as f:
        try:
            write(f)
        except BaseException:
            f.close()
            target.unlink()
            raise


def run(main):
    os.umask(0o077)
    try:
        print(json.dumps(main(), ensure_ascii=False))
    except (OSError, ValueError, KeyError, TypeError, OverflowError) as exc:
        raise SystemExit(f"处理失败，{exc}") from None
