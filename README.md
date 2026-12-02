# liusheng22/skills

[简体中文](README.zh-CN.md)

An open-source collection of AI agent skills for Antigravity (`agy`), Codex CLI, Claude Code, and other agents that read `SKILL.md` files.

## Available skills

| Skill | What it builds | Live demo |
| --- | --- | --- |
| [`cinema-slides`](skills/cinema-slides/README.md) | A one-take, interactive 3D WebGL presentation in a single HTML file, with physical lighting, continuous camera movement, and a procedural score. | [The Last Invention · 9 acts](https://last-invention.vercel.app) |

## Installation

Install Cinema Slides with the skills CLI.

```sh
npx skills add liusheng22/skills --skill cinema-slides
```

For a manual installation, run the commands for your agent from the repository root.

**Antigravity (`agy`)**

```sh
mkdir -p ~/.gemini/config/skills
cp -R skills/cinema-slides ~/.gemini/config/skills/
```

**Codex CLI**

```sh
mkdir -p ~/.codex/skills
cp -R skills/cinema-slides ~/.codex/skills/
```

## Related plugin

Delegate coding tasks and code reviews from Antigravity (`agy`) to your local Codex CLI with [agy-codex](https://github.com/liusheng22/agy-codex).

## License

[MIT](LICENSE)
