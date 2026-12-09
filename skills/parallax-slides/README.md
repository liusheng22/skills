# Parallax Slides v5

从可读的平面证据出发，制作可逐拍讲解的单文件离线 2.5D 演示。先用真实浏览器拍出决定论点的空间转折，再组织整场的阅读、操作、声场和停顿。请选择能让证据的视点、尺度或空间关系发生变化的实现。 [制作流程](SKILL.md)

## 安装

```sh
npx skills add liusheng22/skills --skill parallax-slides
```

手动安装可将整个 `skills/parallax-slides` 目录复制到智能体读取的位置。

| 智能体 | 目录 |
| --- | --- |
| Antigravity（`agy`） | `~/.gemini/config/skills/parallax-slides` |
| Codex CLI | `~/.codex/skills/parallax-slides` |
| Claude Code | `~/.claude/skills/parallax-slides` |
| 已配置共享技能目录的智能体 | `~/.agents/skills/parallax-slides` |

## 构建与离线交付

在技能目录使用 Node.js 22 或以上版本。作者文件是 HTML 片段，包含 `id="parallax-contract"` 的 JSON、题材自己的样式和交互层，以及一段调用 `ParallaxV5.mount(...)` 的内联脚本。构建器将作者文件和模板中的运行时写入成品。外部素材先改用程序绘制、内联资源或数据 URL，再构建离线文件。 [v5 模板](templates/starter-v5.html) · [构建脚本](scripts/build-parallax.mjs)

```sh
node scripts/build-parallax.mjs path/to/author.html path/to/deck.html
node scripts/verify-parallax.mjs path/to/deck.html
node scripts/verify-parallax.mjs path/to/deck.html --browser --out /tmp/parallax-dailies
```

直接用浏览器打开生成的 HTML。空格、右方向键和空白处短点播放下一拍，左方向键反向播放到上一拍。每拍结束时停驻。A 连续播放，P 暂停或继续，Home 和 End 定位首尾，M 切换静音。WebGL2 场景需要浏览器支持 WebGL2，有声作品在可信互动后激活 Web Audio。 [演讲操作](references/05-presenter-ux-and-dailies-qa.md) · [v4 单文件模板](templates/parallax-starter.html)

## 作者接口

用 `ParallaxV5.mount()` 声明作品。新版作者 JSON 填写 `version`、`duration` 和 `mainShot: {range: [start, end], objectId}`。时间单位为秒，`chapters` 指定演讲逐拍停驻点。证据与读数使用 `time`，停讲时的微动可使用 `ambientTime`。按实际机制选填 `proofs`。 [JSON 字段](references/05-presenter-ux-and-dailies-qa.md#v5-验收契约)

| 参数 | 用途 |
| --- | --- |
| `title`、`chapters` | 标题与叙事节拍位置 |
| `world`、`spatial` | 启用所用的渲染模块，可提供各模块的初始化选项 |
| `setup({ overlay, audio, setDocument, seek, play, pause, ... })` | 安装屏幕层和交互，准备跨帧复用的数据和资源 |
| `frame({ time, ambientTime, previous, width, height, pointer, overlay, world, spatial, ... })` | 按实秒计算构图、对象绘制和投影。可返回声画事件和已声明机制的证明数据 |
| `score`、`events` | 乐谱与已知时刻的对象事件。运行时还可接收帧中即时判定的事件 |
| `destroy()` | 释放作者创建的资源 |

## 本地审片

脚本自测可用 `node scripts/verify-parallax.mjs --self-test`。浏览器审片使用本机 Chrome 或 Chromium，必要时用 `CHROME_PATH` 指定路径。留存桌面、竖屏、主镜头及相邻小拍的记录，再用目标设备连续观看与审听。 [实机验收](references/05-presenter-ux-and-dailies-qa.md)

| 制作问题 | 参考 |
| --- | --- |
| 分镜、数值比例、CJK 排版与编辑 | [01 · 因果分镜与编辑](references/01-editorial-dramaturgy-and-meta.md) |
| 坐标、投影、变形、照明与倒影 | [02 · 空间与光学](references/02-spatial-canvas-and-25d-camera.md) |
| 选取能产生下一层证据的图形装置 | [03 · 活体图形](references/03-living-charts-and-diagrams.md) |
| 活体画中画、相机交接与材质切口 | [04 · 空间连续性](references/04-tactile-surfaces-and-sound.md) |
| 对象指标、演讲操作、浏览器审片 | [05 · 宿主验收](references/05-presenter-ux-and-dailies-qa.md) |
| 主导动机、预入留尾与事件拟音 | [06 · 配乐](references/06-procedural-audio-design.md) |
