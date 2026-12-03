# Parallax Slides v4

`parallax-slides` builds interactive 2D/2.5D motion-graphics films in a single offline HTML file. It shares the act-and-beat clock, causal editing, and procedural scoring approach of `cinema-slides`. Its WebGL2 `PlaneStage` composes physical planes at different depths with sustained, damped pointer parallax. Seven GPU material transitions and `one-take` evolution carry graphics and CJK typography together. A transparent native IME bridge supports live editing, and a six-voice orchestra scores the film in three musical phases with J/L-Cuts. Playback uses WebGL2 and Web Audio without Three.js, a CDN, or heavyweight 3D environments.

`parallax-slides` 将交互式 2D/2.5D 活平面图形电影打包为单个离线 HTML 文件，与 `cinema-slides` 共用实秒节拍、因果剪辑和程序化配乐思路。WebGL2 `PlaneStage` 合成不同深度的物理平面，持续响应阻尼鼠标视差。七套 GPU 材质转场与 `one-take` 让文字、图形同进同出。CJK 禁则排版配有透明原生 IME 编辑桥，六声部乐团以三幕配器和 J/L-Cut 串联全片。播放无需 Three.js、外部 CDN 或重度 3D 场景。

## Starter demo / 引擎示范

The two-act, four-beat starter is **engine plumbing only**. Use the arrow keys or tap empty space to advance. Edit the first title, then inspect its echo in the second act. Press `?` for the presenter controls. Author a new storyboard and original staging for each production. [Standalone starter](templates/parallax-starter.html)

两幕四拍模板**只验证引擎管路**。按方向键或点空白处推进，编辑第一幕标题后在第二幕查看回显，按 `?` 查看操作。业务作品从题材重新分镜与构图，禁止复制烟测布局。 [单文件模板](templates/parallax-starter.html)

## Installation / 安装

```sh
npx skills add liusheng22/skills --skill parallax-slides
```

For manual installation, copy the entire `skills/parallax-slides` directory to a location read by your agent. 手动安装时，将整个技能目录复制到智能体读取的位置。

| Agent / 智能体 | Destination / 目标目录 |
| --- | --- |
| Antigravity (`agy`) | `~/.gemini/config/skills/parallax-slides` |
| Codex CLI | `~/.codex/skills/parallax-slides` |
| Claude Code | `~/.claude/skills/parallax-slides` |
| Agents configured to read shared skills / 已配置共享技能目录的智能体 | `~/.agents/skills/parallax-slides` |

## Local QA / 本地验证

Run from the skill directory with Node.js 22+. Pass a production HTML file to audit it or use the starter to check the installation. 在技能目录使用 Node.js 22 或以上版本运行。可验收成品 HTML，或用模板验证本地安装。

**Static audit and self-test / 静态检查与自测**. The verifier compiles inline JavaScript and checks the offline WebGL2 and presenter contract. The self-test exercises invalid input, forbidden dependencies, audio defects, and UTF-8 HTTP routing. 脚本编译内联 JavaScript，检查离线 WebGL2 与演讲契约。自测覆盖负例、资源与音频门禁，以及 UTF-8 文件名路由。

```sh
node scripts/verify-parallax.mjs --self-test
node scripts/verify-parallax.mjs templates/parallax-starter.html
node scripts/verify-parallax.mjs path/to/deck.html
```

**Chromium Dailies / 浏览器审片**. Install Chrome or Chromium locally. Use `CHROME_PATH` when executable discovery needs a path. The browser audit captures desktop and portrait acts, five-frame strips for adjacent cuts, and registered physical cuts at midpoint. It also checks live rendering, pointer damping, and presenter behavior. 在宿主安装 Chrome 或 Chromium，必要时用 `CHROME_PATH` 指定可执行文件。浏览器审片导出桌面和竖屏逐幕画面、相邻转场五帧胶片条及已注册物理转场中帧，同时检查持续绘制、指针阻尼和演讲交互。

```sh
node scripts/verify-parallax.mjs path/to/deck.html --browser --out /tmp/parallax-dailies
```

## Directory contents / 目录内容

| Contents / 内容 | Path / 路径 |
| --- | --- |
| Authoring workflow and four cinema laws / 制作流程与四条电影准则 | [SKILL.md](SKILL.md) |
| Engine plumbing and two-act smoke test / 引擎管路与两幕烟测 | [parallax-starter.html](templates/parallax-starter.html) |
| Static checks and host dailies / 静态检查与宿主实拍 | [verify-parallax.mjs](scripts/verify-parallax.mjs) |

## Reference guides / 参考指南

| Topic / 主题 | Guide / 指南 |
| --- | --- |
| Causal storyboard, typography, and editing / 因果分镜、排版和编辑 | [01](references/01-editorial-dramaturgy-and-meta.md) |
| Spatial compositing, camera, materials, and optics / 空间合成、相机、材质和光学 | [02](references/02-spatial-canvas-and-25d-camera.md) |
| Living charts and visual mechanisms / 活体图表与机制装置 | [03](references/03-living-charts-and-diagrams.md) |
| Physical cuts and GPU texture continuity / 物理转场与 GPU 纹理连续性 | [04](references/04-tactile-surfaces-and-sound.md) |
| Presenter controls and host review / 演讲操作与宿主审片 | [05](references/05-presenter-ux-and-dailies-qa.md) |
| Three-phase orchestration and frame-locked foley / 三幕配器与帧锁拟音 | [06](references/06-procedural-audio-design.md) |
