---
name: parallax-slides
description: 为数据、机制与观点制作题材原生的单文件 WebGL2 活平面电影（v4）。用因果母题与幕间连续性矩阵编排 Act × Beat，以 PlaneStage 创作 2D/2.5D 多平面、GPU 物理转场、CJK 禁则排版和透明 IME 编辑，并用三幕程序化乐团与 Chromium 连续审片完成交付。
---

# Parallax Slides v4

> **纯引擎管路（Engine Plumbing Only）**。模板的两幕四拍只验证引擎。业务作品必须按题材重新分镜、构图、谱曲。禁止照搬两幕烟测布局，禁止把作品压成固定斜纸板组件或网页仪表盘。 [templates/parallax-starter.html](templates/parallax-starter.html)

与 `cinema-slides` 同宗同源的 **2D/2.5D 活平面图形电影引擎**。单个 HTML 即可离线放映，使用 WebGL2 `PlaneStage` 合成多深度平面，提供七套 GPU 物理转场和 `one-take` 连续演化、持续 `requestAnimationFrame` 与阻尼鼠标视差、CJK 禁则 GPU 排版与透明原生 IME 编辑桥，以及六声部三幕程序化乐团和 J/L-Cut 声桥。前台以宿主支持的 60–120 FPS 为目标，实测帧率随设备与负载变化。

## 分镜先行 · 因果主母题与幕间连续性矩阵

篇幅由题材决定。通常可从 **4–10 幕 × 每幕 2–4 个连续小拍**起草，按论证增减。每幕给观众一个可辨认的对象和可观察的变化。让同一主母题（Hero Motif）铺设伏笔、引发后续动作或在结尾带着新含义回响。先写每道相邻幕缝的幕间连续性矩阵（Seam Continuity Matrix），再实现画面和声音。

| 每道幕间缝 | 写明可审片的动作 |
| --- | --- |
| 因果主母题 | A 幕哪个已经出现的对象或事件引起 B 幕的变化，它将在何处回响 |
| 实体媒介 | 对象如何带出 `tear`、`fold`、`wash`、`flaps`、`slam`、`portal`、`line`、`one-take`，或经 `registerTransition()` 注册的定制转场 |
| Cut-on-Motion | A 以 `Ease.in2` 加速离场，B 带着同方向、同锚点的动作入场，再以 `Ease.out3` 收势 |
| J/L-Cut | B 的环境声和乐句何时预入，A 的余音何时退去，哪些拟音锁定在可见事件上 |

## 四条 2.5D 电影准则

1. **持续运转的多平面舞台。** 用 `PlaneStage` 给题材对象分配深度、材质、光向、层间软影与可选倒影。让相机和各层对阻尼指针产生相对运动，保持停讲后的呼吸。用明暗、材质、尺度和空间组织建立鲜明的视觉气候反差。禁止全片只用一张斜纸板、扁平简笔画或在停讲时停止 `rAF`。
2. **文字、图形与材质一起过缝。** 让正文、标注和图形进入同一 GPU 平面合成，再由转场取样。缩放 UV 时严格向内取样，折面和卷页在越界处露出底图。禁止 DOM 浮字脱皮、边缘像素拖成条纹和重度 3D 越界。单文件内零外部 CDN、零 Three.js，重 3D 地形、建筑与可巡游体积场景请用 `cinema-slides`。
3. **零干扰舞台、真编辑、真数据。** 保持无常驻导航、底栏、播放器和 CTA，演讲工具按需出现。用高 DPI 文字纹理、CJK 行首行尾禁则和投影防撞区保住可读性。点中编辑对象后，把透明原生输入桥放在投影区域，IME 组合期间由输入法接管键盘。按 8 CSS px 区分轻点和拖拽，处理 `pointercancel`。先按默认参数验算真实差值和单位，禁止把 `+0.46` 画成脱离数值比例的假悬崖。
4. **默认有声，配乐和动作同拍。** 启动设 `muted = false` 并预装第一幕乐谱，首次可信交互解锁。按题材选择调式与主导动机，安排铺陈、推进和回响三个音乐阶段，用六声部写配器演进和戏剧静默。J-Cut 预入、L-Cut 留尾，每个拟音对齐可见物理事件。严禁用几声电子哔声代替作曲，严禁持续正弦底噪。

## 参考指南

- 写分镜、核算数据、安排标注或编辑。 [01 · 因果分镜、GPU 排版与原生编辑](references/01-editorial-dramaturgy-and-meta.md)
- 布置多平面、相机、材质、照明与后期。 [02 · 空间合成、2.5D 相机与曝光](references/02-spatial-canvas-and-25d-camera.md)
- 查找适合题材的活体图形和数据装置。 [03 · 活体图表与机制装置词典](references/03-living-charts-and-diagrams.md)
- 选择、实现和调校 GPU 物理转场。 [04 · 物理转场与 GPU 纹理连续性](references/04-tactile-surfaces-and-sound.md)
- 接通演讲控制、持续播放与实机审片。 [05 · 演讲操作、运行契约与宿主审片](references/05-presenter-ux-and-dailies-qa.md)
- 编写三幕配乐、声桥与帧锁拟音。 [06 · 三幕程序化管弦乐与物理拟音](references/06-procedural-audio-design.md)

## 交付验证

在技能目录运行。报告已完成的静态检查、宿主连续审片和实际设备帧率。 [验收脚本](scripts/verify-parallax.mjs)

```sh
node scripts/verify-parallax.mjs --self-test
node scripts/verify-parallax.mjs path/to/deck.html
node scripts/verify-parallax.mjs path/to/deck.html --browser --out /tmp/parallax-dailies
```

逐幕看桌面与竖屏画面，逐道相邻幕缝看五帧胶片条，再按真实手势播放全片，核对动量、视差、输入与声画对点。构图由分镜决定，验收器检查工程行为和画面演进。
