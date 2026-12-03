# liusheng22/skills

[简体中文](README.zh-CN.md)

An open-source collection of AI agent skills for Antigravity (`agy`), Codex CLI, Claude Code, and other agents that read `SKILL.md` files.

## Available skills

| Skill | What it builds | Live demo |
| --- | --- | --- |
| [`cinema-slides`](skills/cinema-slides/README.md) | A one-take, interactive 3D WebGL presentation in a single HTML file, with physical lighting, continuous camera movement, and a procedural score. | [The Last Invention · 9 acts](https://last-invention.vercel.app) |
| [`parallax-slides`](skills/parallax-slides/README.md) | A continuous 2D/2.5D living-plane presentation in a single HTML file, with a WebGL2 multi-plane physical compositor, GPU material transitions (tear, fold, water wash, split-flap, letterpress), live IME editing, damped pointer parallax, and a 3-act procedural orchestra. | — |
| [`product-video-pipeline`](skills/product-video-pipeline/README.md) | Product videos from brief and storyboard through sample iteration, export checks, visual review, and versioned delivery. | — |
| [`wxkit`](skills/wxkit/README.md) | Local read-only WeChat 4.x workflows via `wxkit` CLI: unread & incremental messages, daily briefings, action/commitment tracking, contact dossiers, group digests, chat stats, labels/announcements, favorites, and batched emoji export. | — |

## Installation

Run the skills CLI command for the skill you want to install.

```sh
npx skills add liusheng22/skills --skill cinema-slides
npx skills add liusheng22/skills --skill parallax-slides
npx skills add liusheng22/skills --skill product-video-pipeline
npx skills add liusheng22/skills --skill wxkit
```

For a manual installation, create your agent's skills directory and run the copy command for your chosen skill from the repository root.

**Antigravity (`agy`)**

```sh
mkdir -p ~/.gemini/config/skills
cp -R skills/cinema-slides ~/.gemini/config/skills/
cp -R skills/parallax-slides ~/.gemini/config/skills/
cp -R skills/product-video-pipeline ~/.gemini/config/skills/
cp -R skills/wxkit ~/.gemini/config/skills/
```

**Codex CLI**

```sh
mkdir -p ~/.codex/skills
cp -R skills/cinema-slides ~/.codex/skills/
cp -R skills/parallax-slides ~/.codex/skills/
cp -R skills/product-video-pipeline ~/.codex/skills/
cp -R skills/wxkit ~/.codex/skills/
```

## Related plugin

Delegate coding tasks and code reviews from Antigravity (`agy`) to your local Codex CLI with [agy-codex](https://github.com/liusheng22/agy-codex).

## License

[MIT](LICENSE)
