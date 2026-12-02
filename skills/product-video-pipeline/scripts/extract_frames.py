#!/usr/bin/env python3
"""Extract review frames at explicit timestamps or a regular interval."""

import argparse
import json
import math
import shutil
import subprocess
import sys
from pathlib import Path


def positive(value):
    try:
        number = float(value)
    except ValueError as exc:
        raise argparse.ArgumentTypeError("expected a number") from exc
    if not math.isfinite(number) or number <= 0:
        raise argparse.ArgumentTypeError("expected a finite positive number")
    return number


def timestamps(value):
    try:
        numbers = [float(part.strip()) for part in value.split(",")]
    except ValueError as exc:
        raise argparse.ArgumentTypeError("timestamps must be comma-separated seconds") from exc
    if not numbers or any(not math.isfinite(n) or n < 0 for n in numbers):
        raise argparse.ArgumentTypeError("timestamps must be finite and nonnegative")
    return numbers


def video_duration(data):
    video = next((
        stream for stream in data.get("streams", [])
        if stream.get("codec_type") == "video" and not stream.get("disposition", {}).get("attached_pic")
    ), {})
    for source in (data.get("format") or {}, video):
        try:
            seconds = float(source.get("duration"))
        except (TypeError, ValueError):
            continue
        if math.isfinite(seconds) and seconds > 0:
            return seconds
    raise ValueError("duration must be finite and positive")


def run():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("video", type=Path)
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument("--at", type=timestamps, help="comma-separated timestamps in seconds")
    group.add_argument("--every", type=positive, help="sample interval in seconds")
    parser.add_argument("--output", required=True, type=Path, help="new directory for extracted frames")
    parser.add_argument("--max-frames", type=int, default=120)
    args = parser.parse_args()
    if args.max_frames < 1:
        parser.error("--max-frames must be positive")
    if not args.video.is_file():
        print("input video not found", file=sys.stderr)
        return 2
    if not shutil.which("ffprobe") or not shutil.which("ffmpeg"):
        print("ffprobe and ffmpeg are required on PATH", file=sys.stderr)
        return 2
    probe = subprocess.run(
        ["ffprobe", "-v", "error", "-show_streams", "-show_format", "-of", "json", str(args.video)],
        capture_output=True, text=True, check=False,
    )
    if probe.returncode:
        print(probe.stderr.strip(), file=sys.stderr)
        return 1
    try:
        duration = video_duration(json.loads(probe.stdout))
    except ValueError as exc:
        print(f"cannot determine video duration: {exc}", file=sys.stderr)
        return 1
    if args.every:
        count = math.ceil(duration / args.every)
        if count > args.max_frames:
            print(f"{count} frames exceeds --max-frames {args.max_frames}", file=sys.stderr)
            return 2
        times = [i * args.every for i in range(count) if i * args.every < duration]
    else:
        times = args.at
    if len(times) > args.max_frames or any(t >= duration for t in times):
        print("timestamps must be within the video and within --max-frames", file=sys.stderr)
        return 2
    try:
        args.output.mkdir(parents=True, exist_ok=False)
    except OSError as exc:
        print(f"cannot create new output directory: {exc}", file=sys.stderr)
        return 2
    frames = []
    for index, time in enumerate(times):
        filename = f"frame_{index:03d}_{time:010.3f}s.png"
        output = args.output / filename
        result = subprocess.run(
            ["ffmpeg", "-v", "error", "-ss", f"{time:.6f}", "-i", str(args.video),
             "-frames:v", "1", "-update", "1", str(output)],
            stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, text=True, check=False,
        )
        if result.returncode or not output.is_file() or output.stat().st_size == 0:
            print(f"frame extraction failed at {time}s: {result.stderr.strip()}", file=sys.stderr)
            return 1
        frames.append({"seconds": time, "file": filename})
    manifest = {"source": str(args.video), "duration_seconds": duration, "frames": frames}
    (args.output / "frames.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"ok": True, "output": str(args.output), "count": len(frames)}, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(run())
