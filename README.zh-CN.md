# liusheng22/skills

[English](README.md)

这是一个开源 AI 智能体技能集，适用于 Antigravity（`agy`）、Codex CLI、Claude Code 以及其他能读取 `SKILL.md` 的智能体。

## 可用技能

| 技能 | 用途 | 在线演示 |
| --- | --- | --- |
| [`cinema-slides`](skills/cinema-slides/README.md) | 在单个 HTML 文件中制作一镜到底的交互式 3D WebGL 演示，以物理光照、连续运镜和程序化配乐串联各幕。 | [《最后的发明》· 九幕](https://last-invention.vercel.app) |
| [`parallax-slides`](skills/parallax-slides/README.md) | 在单个 HTML 文件中制作连续 2D/2.5D 活平面图形电影演示，融合 WebGL2 多平面光影材质、撕纸/折纸/水波/翻牌物理着色器转场、真可编辑活画布、阻尼指针多层视差与三幕程序化乐团配乐。 | — |
| [`product-video-pipeline`](skills/product-video-pipeline/README.md) | 从产品简报和分镜出发，迭代样片，核验导出规格、抽帧审片并按版本交付成片。 | — |
| [`wxkit`](skills/wxkit/README.md) | 基于 `wxkit` CLI 的微信 4.x 本地只读工作流：未读与增量消息、每日简报、待回复与承诺追踪、联系人复盘、防折叠群聊摘要、聊天统计、标签与群公告、收藏夹以及收藏表情分组导出。 | — |

## 安装

使用 skills CLI，运行所需技能对应的安装命令。

```sh
npx skills add liusheng22/skills --skill cinema-slides
npx skills add liusheng22/skills --skill parallax-slides
npx skills add liusheng22/skills --skill product-video-pipeline
npx skills add liusheng22/skills --skill wxkit
```

如需手动安装，在仓库根目录创建对应智能体的技能目录，再运行所需技能对应的复制命令。

**Antigravity（`agy`）**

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

## 相关插件

在 Antigravity（`agy`）中，可将编码和代码审查任务委派给本地 Codex CLI。参见 [agy-codex](https://github.com/liusheng22/agy-codex)。

## 许可证

[MIT](LICENSE)
