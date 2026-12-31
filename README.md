# liusheng22/skills

[简体中文](README.zh-CN.md)

An open-source collection of AI agent skills for Antigravity (`agy`), Codex CLI, Claude Code, and other agents that read `SKILL.md` files.

## Available skills

| Skill | What it builds | Live demo |
| --- | --- | --- |
| [`cinema-slides`](skills/cinema-slides/README.md) | A one-take, interactive 3D WebGL presentation in a single HTML file, with physical lighting, continuous camera movement, and a procedural score. | [The Last Invention · 9 acts](https://last-invention.vercel.app) |
| [`parallax-slides`](skills/parallax-slides/README.md) | Build an offline, single-file 2.5D presentation that takes readable visual evidence through a spatial change that reveals the subject, with presenter-controlled beats and a score shaped by the story. | N/A |
| [`product-video-pipeline`](skills/product-video-pipeline/README.md) | Product videos from brief and storyboard through sample iteration, export checks, visual review, and versioned delivery. | N/A |
| [`wxkit`](skills/wxkit/README.md) | Ask an AI agent to search WeChat conversations, prepare a daily briefing, export chats with media, or review disk usage before cleanup. | N/A |
| [`wechat-annual-review`](skills/wechat-annual-review/README.md) | Create WeChat year-in-review reports in three modes: personal (8 scenes), single group (8 scenes, with group owner highlights), and dedicated group-owner review (7 scenes). Supports local real names by default with one-click anonymization, offline HTML preview, PNG posters, and HyperFrames vertical videos. Requires the `wxkit` CLI. | N/A |

## Installation

Run the skills CLI command for the skill you want to install.

```sh
npx skills add liusheng22/skills --skill cinema-slides
npx skills add liusheng22/skills --skill parallax-slides
npx skills add liusheng22/skills --skill product-video-pipeline
npx skills add liusheng22/skills --skill wxkit
npx skills add liusheng22/skills --skill wechat-annual-review
```

The `wxkit` Skill requires the [wxkit CLI](https://github.com/liusheng22/wxkit). Add `-g` to the command above to use it across projects.

Or skip the paths entirely: give an agent the repository URL and ask it to install the skill into its own skills directory.

> Follow https://github.com/liusheng22/wxkit to install and verify the wxkit CLI and companion Skill. Leave my WeChat data untouched.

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
| [wxkit](https://github.com/liusheng22/wxkit) | A WeChat toolkit for AI agents. [Install the CLI](https://github.com/liusheng22/wxkit) before using the Skill. MCP is optional. |
| [agy-codex](https://github.com/liusheng22/agy-codex) | Native Antigravity plugin: planning and acceptance stay in agy, implementation and review go to the local Codex CLI. Not a skill; install with `agy plugin install https://github.com/liusheng22/agy-codex`. |

## License

[MIT](LICENSE)
