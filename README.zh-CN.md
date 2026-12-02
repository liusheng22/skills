# liusheng22/skills

[English](README.md)

这是一个开源 AI 智能体技能集，适用于 Antigravity（`agy`）、Codex CLI、Claude Code 以及其他能读取 `SKILL.md` 的智能体。

## 可用技能

| 技能 | 用途 | 在线演示 |
| --- | --- | --- |
| [`cinema-slides`](skills/cinema-slides/README.md) | 在单个 HTML 文件中制作一镜到底的交互式 3D WebGL 演示，以物理光照、连续运镜和程序化配乐串联各幕。 | [《最后的发明》· 九幕](https://last-invention.vercel.app) |

## 安装

使用 skills CLI 安装 Cinema Slides。

```sh
npx skills add liusheng22/skills --skill cinema-slides
```

如需手动安装，在仓库根目录运行对应智能体的命令。

**Antigravity（`agy`）**

```sh
mkdir -p ~/.gemini/config/skills
cp -R skills/cinema-slides ~/.gemini/config/skills/
```

**Codex CLI**

```sh
mkdir -p ~/.codex/skills
cp -R skills/cinema-slides ~/.codex/skills/
```

## 相关插件

在 Antigravity（`agy`）中，可将编码和代码审查任务委派给本地 Codex CLI。参见 [agy-codex](https://github.com/liusheng22/agy-codex)。

## 许可证

[MIT](LICENSE)
