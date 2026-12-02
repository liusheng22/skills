# Product Video Pipeline

Turn a product brief into a versioned video delivery using your available recording, rendering, and editing tools. Break down reference footage and keep a factuality ledger that ties each product claim to its source. Use that evidence to storyboard the film and iterate on a representative sample. Before delivery, check the export with FFmpeg, inspect extracted frames, and play back transitions and audio.

用现有的录屏、渲染和剪辑工具，从产品简报推进到按版本交付。拆解参考片，逐项记录产品主张、依据和素材来源，再据此编写分镜、迭代代表性样片。交付前用 FFmpeg 核验导出规格，抽帧检查画面，并回放核对转场和声音。

## Installation / 安装

```sh
npx skills add liusheng22/skills --skill product-video-pipeline
```

For manual installation, copy the entire `skills/product-video-pipeline` folder into the parent directory for your agent. Create that directory if needed.

手动安装时，将整个 `skills/product-video-pipeline` 文件夹复制到对应的父目录。如果父目录尚不存在，请先创建。

| Agent / 智能体 | Parent directory / 父目录 |
| --- | --- |
| Antigravity (`agy`) | `~/.gemini/config/skills/` |
| Codex CLI | `~/.codex/skills/` |
| Claude Code | `~/.claude/skills/` |
| Shared / 共享 | `~/.agents/skills/` |

## Review helpers / 审片脚本

The scripts use the Python 3 standard library. Put `ffprobe` on your `PATH` for metadata checks and `ffmpeg` for full decoding and frame extraction. Run these examples from the skill directory with your exported video.

脚本仅使用 Python 3 标准库。请确保能从 `PATH` 调用 `ffprobe` 读取元数据，以及 `ffmpeg` 完整解码和抽帧。在技能目录下运行以下示例，将视频文件名换成实际导出文件。

```sh
python3 scripts/check_video.py film.mp4 --decode
python3 scripts/extract_frames.py film.mp4 --at 0,1.5 --output review-frames
```

Both commands print JSON. Choose timestamps inside the video, or replace `--at 0,1.5` with `--every 2` to sample every two seconds. The output directory must be new. It receives the PNGs and their timestamps in `frames.json`.

两条命令都输出 JSON。可指定片内时间点，也可将 `--at 0,1.5` 换成 `--every 2`，每两秒抽一帧。输出目录必须尚不存在，脚本会在其中保存 PNG 图片，并将对应时间点写入 `frames.json`。

## Contents / 目录

| File / 文件 | Purpose / 用途 |
| --- | --- |
| [`SKILL.md`](SKILL.md) | Production workflow / 制作流程 |
| [`references/creative.md`](references/creative.md) | References, evidence, and sample iteration / 参考片拆解、事实依据与样片迭代 |
| [`references/review.md`](references/review.md) | Export review and handoff / 成片审阅与移交 |
| [`assets/project-template.md`](assets/project-template.md) | Brief, evidence ledger, storyboard, and version log / 简报、事实记录、分镜与版本记录 |
| [`scripts/check_video.py`](scripts/check_video.py) | Inspect metadata and optionally decode the export / 检查元数据，可选完整解码 |
| [`scripts/extract_frames.py`](scripts/extract_frames.py) | Extract timestamped frames for visual review / 按时间点抽帧供审片 |
