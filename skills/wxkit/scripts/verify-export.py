"""Verify chat JSONL, its CLI receipt and local media against a manifest."""
import argparse
from collections import Counter
import json
from pathlib import Path
import re

from chat_io import media_file, output_path, records, run, sha256, write_new


def main():
    parser = argparse.ArgumentParser(description="核对聊天导出条数、回执和媒体哈希")
    parser.add_argument("source", type=Path)
    parser.add_argument("--receipt", type=Path, help="本次 CLI 的 JSON 回执")
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--manifest", type=Path, help="首次建立校验清单")
    mode.add_argument("--check", type=Path, help="复核已有清单")
    args = parser.parse_args()
    source = args.source.resolve(strict=True)
    hashes = {}
    changed = set()
    counts = Counter()
    missing = []
    n = 0
    for n, row in enumerate(records(source), 1):
        media = row.get("media")
        if not media:
            continue
        status = media["status"]
        counts[status] += 1
        if status != "available":
            continue
        file = media_file(source, media)
        rel = media["relative_path"]
        if rel not in hashes:
            hashes[rel] = sha256(file) if file.is_file() else None
            if hashes[rel] is None:
                missing.append(rel)
            elif re.fullmatch("[0-9a-f]{64}", file.stem) and hashes[rel] != file.stem:
                changed.add(rel)
    manifest = {"rows": n, "sha256": sha256(source), "assets": hashes}
    if args.check:
        old = json.loads(args.check.read_text(encoding="utf-8"))
        if not isinstance(old, dict) or not isinstance(old.get("assets"), dict):
            raise ValueError("清单格式无效")
        if old["rows"] != n or old["sha256"] != manifest["sha256"]:
            changed.add(source.name)
        changed.update(k for k in old["assets"].keys() | hashes.keys()
                       if old["assets"].get(k) != hashes.get(k))
    complete = None
    matches = None
    file_matches = None
    if args.receipt:
        receipt = json.loads(args.receipt.read_text(encoding="utf-8-sig"))
        if isinstance(receipt, list):
            if len(receipt) != 1:
                raise ValueError("需要一个导出回执")
            receipt = receipt[0]
        if not isinstance(receipt, dict):
            raise ValueError("需要一个导出回执对象")
        expected = receipt["exported_total"] if receipt.get("incremental") else receipt["exported"]
        if type(expected) is not int or expected < 0:
            raise ValueError("回执条数无效")
        matches = n == expected
        if "file_sha256" in receipt:
            file_matches = receipt["file_sha256"] == manifest["sha256"]
        elif "out" in receipt:
            out = Path(receipt["out"])
            file_matches = source in (out.resolve(), (args.receipt.parent / out).resolve())
        complete = receipt.get("messages_complete")
        if complete is not None and type(complete) is not bool:
            raise ValueError("回执完整性标记无效")
        if not matches or file_matches is False or receipt.get("skipped_shards") or receipt.get("truncated"):
            complete = False
    ok = matches is not False and file_matches is not False and not missing and not changed
    if args.manifest and ok:
        write_new(output_path(args.manifest), lambda f: json.dump(manifest, f, ensure_ascii=False))
    report = {"files_ok": ok, "rows": n, "receipt_count_matches": matches,
              "receipt_file_matches": file_matches,
              "messages_complete": complete, "media": dict(counts),
              "missing": missing, "changed": sorted(changed)}
    if not ok or complete is False:
        print(json.dumps(report, ensure_ascii=False))
        raise SystemExit(1)
    return report


if __name__ == "__main__":
    run(main)
