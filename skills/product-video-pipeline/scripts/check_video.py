#!/usr/bin/env python3
"""Inspect a video and optionally check project-specific expectations."""

import argparse
import json
import math
import shutil
import subprocess
import sys
from fractions import Fraction
from pathlib import Path


def positive(value):
    try:
        result = float(value)
    except ValueError as exc:
        raise argparse.ArgumentTypeError("expected a number") from exc
    if not math.isfinite(result) or result <= 0:
        raise argparse.ArgumentTypeError("expected a finite positive number")
    return result


def ratio(value):
    try:
        result = float(Fraction(value))
        return result if math.isfinite(result) and result > 0 else None
    except (TypeError, ValueError, ZeroDivisionError):
        return None


def duration_value(value):
    try:
        result = float(value)
        return result if math.isfinite(result) and result >= 0 else None
    except (TypeError, ValueError):
        return None


def run():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("video", type=Path)
    parser.add_argument("--duration", type=positive, help="expected seconds")
    parser.add_argument("--duration-tolerance", type=positive, default=0.15)
    parser.add_argument("--width", type=int)
    parser.add_argument("--height", type=int)
    parser.add_argument("--fps", type=positive, help="expected average frames per second")
    parser.add_argument("--fps-tolerance", type=positive, default=0.02)
    parser.add_argument("--video-codec")
    parser.add_argument("--audio-codec")
    parser.add_argument("--audio", choices=("present", "absent", "any"), default="any")
    parser.add_argument("--decode", action="store_true", help="fully decode video and audio")
    parser.add_argument("--report", type=Path, help="write JSON to a new file")
    args = parser.parse_args()
    if args.width is not None and args.width <= 0 or args.height is not None and args.height <= 0:
        parser.error("width and height must be positive")

    checks = []

    def check(name, passed, actual, expected):
        checks.append({"name": name, "ok": bool(passed), "actual": actual, "expected": expected})

    report = {"file": str(args.video), "metadata": {}, "checks": checks}
    if not args.video.is_file():
        check("input_file", False, "not found or not a file", "existing file")
    elif not shutil.which("ffprobe"):
        check("ffprobe", False, "not found", "available on PATH")
    else:
        probe = subprocess.run(
            ["ffprobe", "-v", "error", "-show_streams", "-show_format", "-of", "json", str(args.video)],
            capture_output=True, text=True, check=False,
        )
        if probe.returncode:
            check("probe", False, probe.stderr.strip()[-2000:], "readable media")
        else:
            try:
                data = json.loads(probe.stdout)
            except json.JSONDecodeError as exc:
                check("probe", False, str(exc), "valid ffprobe JSON")
                data = {}
            if data:
                streams = data.get("streams", [])
                videos = [s for s in streams if s.get("codec_type") == "video" and not s.get("disposition", {}).get("attached_pic")]
                audios = [s for s in streams if s.get("codec_type") == "audio"]
                check("video_stream", bool(videos), len(videos), "at least one")
                if videos:
                    video = videos[0]
                    duration = duration_value(data.get("format", {}).get("duration"))
                    if duration is None:
                        duration = duration_value(video.get("duration"))
                    fps = ratio(video.get("avg_frame_rate")) or ratio(video.get("r_frame_rate"))
                    report["metadata"] = {
                        "duration_seconds": duration,
                        "width": video.get("width"), "height": video.get("height"),
                        "average_fps": fps, "nominal_fps": ratio(video.get("r_frame_rate")),
                        "video_codec": video.get("codec_name"), "pixel_format": video.get("pix_fmt"),
                        "audio_streams": [{"codec": s.get("codec_name"), "channels": s.get("channels"),
                                           "sample_rate": s.get("sample_rate")} for s in audios],
                    }
                    check("duration_available", duration is not None, duration, "finite duration")
                    if args.duration is not None:
                        check("duration", duration is not None and abs(duration - args.duration) <= args.duration_tolerance,
                              duration, {"seconds": args.duration, "tolerance": args.duration_tolerance})
                    if args.width is not None:
                        check("width", video.get("width") == args.width, video.get("width"), args.width)
                    if args.height is not None:
                        check("height", video.get("height") == args.height, video.get("height"), args.height)
                    if args.fps is not None:
                        check("average_fps", fps is not None and abs(fps - args.fps) <= args.fps_tolerance,
                              fps, {"fps": args.fps, "tolerance": args.fps_tolerance})
                    if args.video_codec:
                        check("video_codec", video.get("codec_name") == args.video_codec,
                              video.get("codec_name"), args.video_codec)
                    if args.audio != "any":
                        check("audio", bool(audios) == (args.audio == "present"), len(audios), args.audio)
                    if args.audio_codec:
                        actual = audios[0].get("codec_name") if audios else None
                        check("audio_codec", actual == args.audio_codec, actual, args.audio_codec)
                    if args.decode:
                        if not shutil.which("ffmpeg"):
                            check("full_decode", False, "ffmpeg not found", "complete decode")
                        else:
                            result = subprocess.run(
                                ["ffmpeg", "-v", "error", "-xerror", "-i", str(args.video),
                                 "-map", "0:" + str(video["index"]), "-map", "0:a?", "-f", "null", "-"],
                                stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, text=True, check=False,
                            )
                            check("full_decode", result.returncode == 0,
                                  "passed" if result.returncode == 0 else result.stderr.strip()[-2000:],
                                  "complete decode")
    report["ok"] = bool(checks) and all(item["ok"] for item in checks)
    output = json.dumps(report, ensure_ascii=False, indent=2) + "\n"
    if args.report:
        try:
            with args.report.open("x", encoding="utf-8") as target:
                target.write(output)
        except OSError as exc:
            print(f"cannot write report: {exc}", file=sys.stderr)
            return 2
    print(output, end="")
    return 0 if report["ok"] else 1


if __name__ == "__main__":
    sys.exit(run())
