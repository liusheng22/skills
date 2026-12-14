# liusheng22/skills

[简体中文](README.zh-CN.md)

An open-source collection of AI agent skills for Antigravity (`agy`), Codex CLI, Claude Code, and other agents that read `SKILL.md` files.

## Available skills

| Skill | What it builds | Live demo |
| --- | --- | --- |
| [`cinema-slides`](skills/cinema-slides/README.md) | A one-take, interactive 3D WebGL presentation in a single HTML file, with physical lighting, continuous camera movement, and a procedural score. | [The Last Invention · 9 acts](https://last-invention.vercel.app) |
| [`parallax-slides`](skills/parallax-slides/README.md) | Build an offline, single-file 2.5D presentation that takes readable visual evidence through a spatial change that reveals the subject, with presenter-controlled beats and a score shaped by the story. | N/A |
| [`product-video-pipeline`](skills/product-video-pipeline/README.md) | Product videos from brief and storyboard through sample iteration, export checks, visual review, and versioned delivery. | N/A |
| [`wxkit`](skills/wxkit/README.md) | WeChat 4.x workflows using the [wxkit CLI](https://github.com/liusheng22/wxkit) with local, read-only queries by default. Review unread and new messages, audit recalls, browse Moments, decrypt images, export and transcribe voice messages, and generate reports, payment and file summaries, and relationship analysis. Prepare daily briefings, contact dossiers and group digests, track commitments, look up labels, announcements and favorites, and export emoji in batches. Includes message monitoring, an HTTP service and reversible quarantine cleanup. | N/A |

## Installation

Run the skills CLI command for the skill you want to install.

```sh
npx skills add liusheng22/skills --skill cinema-slides
npx skills add liusheng22/skills --skill parallax-slides
npx skills add liusheng22/skills --skill product-video-pipeline
npx skills add liusheng22/skills --skill wxkit
```

The `wxkit` skill requires the [`wxkit` CLI](https://github.com/liusheng22/wxkit) on your computer. Follow the repository instructions to install it before first use.

Or skip the paths entirely: give an agent the repository URL and ask it to install the skill into its own skills directory.

> Clone https://github.com/liusheng22/skills and install the `wxkit` skill into your skills directory.

For a manual install, copy the skill folder into your agent's skills directory.

| Agent | Skills directory |
| --- | --- |
| Antigravity (`agy`) | `~/.gemini/config/skills` |
| Codex CLI | `~/.agents/skills` |
| Claude Code | `~/.claude/skills` |

```sh
dir=~/.claude/skills   # use your agent's directory
mkdir -p "$dir"
cp -R skills/wxkit "$dir/"
```

## Related tools and plugins

| Project | Purpose |
| --- | --- |
| [wxkit](https://github.com/liusheng22/wxkit) | A local, read-only data engine for WeChat 4.x with a CLI and an MCP server. The `wxkit` skill relies on this tool. [Install it separately](https://github.com/liusheng22/wxkit). |
| [agy-codex](https://github.com/liusheng22/agy-codex) | Native Antigravity plugin: planning and acceptance stay in agy, implementation and review go to the local Codex CLI. Not a skill; install with `agy plugin install https://github.com/liusheng22/agy-codex`. |

## License

[MIT](LICENSE)
