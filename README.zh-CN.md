# liusheng22/skills

[English](README.md)

这是一个开源 AI 智能体技能集，适用于 Antigravity（`agy`）、Codex CLI、Claude Code 以及其他能读取 `SKILL.md` 的智能体。

## 可用技能

| 技能 | 用途 | 在线演示 |
| --- | --- | --- |
| [`cinema-slides`](skills/cinema-slides/README.md) | 在单个 HTML 文件中制作一镜到底的交互式 3D WebGL 演示，以物理光照、连续运镜和程序化配乐串联各幕。 | [《最后的发明》· 九幕](https://last-invention.vercel.app) |
| [`parallax-slides`](skills/parallax-slides/README.md) | 在单个 HTML 文件中制作连续 2D/2.5D 活平面图形电影演示，融合 WebGL2 多平面光影材质、撕纸/折纸/水波/翻牌物理着色器转场、真可编辑活画布、阻尼指针多层视差与三幕程序化乐团配乐。 | 暂无 |
| [`product-video-pipeline`](skills/product-video-pipeline/README.md) | 从产品简报和分镜出发，迭代样片，核验导出规格、抽帧审片并按版本交付成片。 | 暂无 |
| [`wxkit`](skills/wxkit/README.md) | 让 AI 助手跨群查消息、整理每日简报、导出图文聊天记录、生成年度报告，或在清理前列出占空间的文件。 | 暂无 |
| [`wechat-annual-review`](skills/wechat-annual-review/README.md) | 用 `wxkit` CLI 制作个人八幕、单群八幕、群主七幕年度述职三套微信年度回顾。支持本机真名直出与一键匿名打码、离线 HTML 预览、按幕导出 PNG 海报，以及 HyperFrames 竖屏短片。 | 暂无 |

## 安装

使用 skills CLI，运行所需技能对应的安装命令。

```sh
npx skills add liusheng22/skills --skill cinema-slides
npx skills add liusheng22/skills --skill parallax-slides
npx skills add liusheng22/skills --skill product-video-pipeline
npx skills add liusheng22/skills --skill wxkit
npx skills add liusheng22/skills --skill wechat-annual-review
```

使用 wxkit 还需要[安装 CLI](https://github.com/liusheng22/wxkit)。想在多个项目中使用同一份 Skill，可在安装命令后加 `-g`。也可以直接请 Agent 安装。

> 请按 https://github.com/liusheng22/wxkit 的说明安装并验证 wxkit CLI 和配套 Skill，暂时不要访问微信数据。


## 相关工具与插件

| 项目 | 用途 |
| --- | --- |
| [wxkit](https://github.com/liusheng22/wxkit) | 为 AI Agent 打造的微信工具箱。使用 Skill 前请先[安装 CLI](https://github.com/liusheng22/wxkit)，可按需配置 MCP。 |
| [agy-codex](https://github.com/liusheng22/agy-codex) | Antigravity 原生插件：规划、验收留在 agy，实施和审查交给本机 Codex CLI。不是 skill，用 `agy plugin install https://github.com/liusheng22/agy-codex` 安装。 |

## 许可证

[MIT](LICENSE)
