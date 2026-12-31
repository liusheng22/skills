---
name: wechat-annual-review
description: 用 wxkit 年度统计或合成样例制作微信个人八幕回顾、单群八幕回顾、群主七幕年度述职回顾、可调整分享内容的离线 HTML、分幕 PNG 海报和可选 HyperFrames 短片。支持真名直出、匿名分享、修改文案、换表情及深浅主题。
---

# 微信年度回顾

先交付可预览和调整的 HTML。用户需要图片时从页内导出 PNG，需要视频工程或短片时再启动 HyperFrames。命令在本技能目录运行，输出到独立的新目录。

## 选择范围

1. 阅读 [数据与隐私](references/privacy-and-data.md)。没有真实数据授权、只想看样式或执行测试时只用内置合成样例。不得用真实账号做冒烟测试。
2. 默认使用 [个人八幕](references/personal-design.md)。[群聊八幕](references/group-design.md)（`--mode group`）统计指定单群整体；[群主七幕述职](references/owner-design.md)（`--mode owner`）专门聚焦指定单群的群主本人（发言走势、一呼百应速度、出勤作息、群主亲信榜、画风、口头禅与全年出勤日历）。单群和群主版均必须指定 `--chat`。先确认年份、时区和账号，多账号由用户指定。
3. 仅真实请求需要事先核对 `wxkit --version`、`wxkit report --help`、`wxkit emoji extract --help`。默认离线提取。短句搜索、单群深度统计、联网补图各自需要明确授权。不要向模型提供原始报告、消息、账号或 `names.local.json` 映射。

## 用合成数据生成网页

```sh
python3 scripts/extract_review_data.py --mode personal --fixture tests/fixtures/personal-sample.json --count-words --offline --out-dir work/personal
python3 scripts/build_interactive_html.py --review work/personal/review.json --output work/personal-review.html
python3 scripts/extract_review_data.py --mode group --fixture tests/fixtures/group-sample.json --offline --out-dir work/group
python3 scripts/build_interactive_html.py --review work/group/review.json --output work/group-review.html
python3 scripts/extract_review_data.py --mode owner --fixture tests/fixtures/owner-sample.json --offline --out-dir work/owner
python3 scripts/build_interactive_html.py --review work/owner/review.json --output work/owner-review.html
```

夹具的 `--count-words` 只选用预置合成计数。真实请求时将 `--fixture …` 替换成已确认的 `--year YYYY --tz +08:00`，需要时传 `--wxid`，单群另传 `--chat`。保留 `--offline`，默认去掉 `--count-words`。输入报告包含分片错误时停止。

单群默认只用基础统计，并在本机同目录额外写入 `names.local.json`（仅含群名和群友昵称映射，不进 `review.json`、不提供给模型），供网页和视频工程直接载入真实群名与群友昵称；若用户要公开发布纯匿名版本，加 `--anonymous`。用户明确允许在本机处理该群正文后，再核对 `wxkit messages export --help` 并增加 `--deep-group`。只通过匿名管道流式统计，不把 JSONL 保存到普通文件。短句榜还需要 `--count-words`。若深度导出不可用、日期乱序或总量不符，保留基础报告并说明缺少哪些统计。发言榜和特别榜单共用成员编号，禁止向模型暴露原始映射或依靠昵称猜测身份。

## 分享设置与交付

个人版依次为聊了多少、回复速度、聊天作息、私聊与群聊、都发了什么、常用短句、年度斗图、年度名片（8 幕 40 秒）。群聊版依次为这一群人、摸鱼与刷屏、发言榜、特别榜单、接话搭档、复读与热词、都发了什么、群聊名片（8 幕 40 秒，加 `--owner-edition` 含独立群主考勤幕为 9 幕 45 秒）。群主版（`--mode owner`）依次为群主驾到、权威与翻车、水群与守门、说话怪癖、群主关系网、神图与口头禅、群主述职卡（7 幕 35 秒，含群主真实表情包、失联/聊死/独白/打哈剖析与五维雷达图）。三版的 HTML 和新建视频工程均默认使用微信浅色模式（`light`）。在网页「分享设置」中可一键切换深浅色。生成时加 `--theme dark` 可指定深色模式。

- 个人版可改「年度标签」，语气可选「平实」「轻松」「极简」。开关有「隐藏消息总数」「隐藏深夜统计」「隐藏私聊与群聊」「隐藏常用短句」「隐藏撤回统计」「显示红包次数」。
- 群聊版可改「群标签」，语气可选「热闹」「平实」「极简」。开关有「隐藏消息总数」「显示上班摸鱼」「显示接话搭档」「显示群主考勤专场」「隐藏群常用词」「隐藏撤回统计」「显示红包统计」。存在本机 `names.local.json` 时，HTML 与视频工程默认直接显示真实群名、群主与群友昵称；网页右侧可一键开启「匿名显示（隐藏群名与昵称）」方便截图/导图，或用 `--anonymous` 生成不含真名的纯匿名成品。标准群聊版为 8 幕 40 秒（全片贯穿群主徽章、发言榜群主补充卡与群聊名片群主署名）；若要生成含独立「群主考勤」幕的 9 幕 45 秒群主版，构建 HTML 或视频工程时加 `--owner-edition`。
- 群主版（`--mode owner`）可改「群主标签」，语气可选「热闹」「平实」「极简」。开关有「隐藏消息总数」「隐藏深夜统计」「显示群主亲信榜」「隐藏群主口头禅」「显示群主红包」。同样默认从本机 `names.local.json` 直接展示真实群名、群主与亲信群友昵称，支持网页一键匿名打码或 `--anonymous` 生成纯匿名成品。

「发言榜」前五名依次叫头号话痨、全勤选手、接话很快、常来冒泡、捧场王，按发言条数排名。「特别榜单」按各项次数选出熬夜冠军、早起第一名、冷场救星、语音大户、斗图大户和资料搬运工。

- 核对 `review.json` 的收发总数、日期、匿名字段与缺失项。逐张检查 `stickers-contact-sheet.html`。隐藏槽位不会从 HTML 或工程删除候选图片。像素中含有身份信息时应重新制作，必要时用 `--top-stickers 0` 排除全部图片。
- 网页操作仅在当前页面有效，持久修改用两个生成器共享的 `--copy-json`、`--set-var`、`--theme` 和个人版 `--swap-sticker`。
- 导图时打开「导出分享海报」，选择可见章节和比例，核对预览后点「下载 PNG」。检查实际文件的尺寸、名称、内容和匿名状态。只交付用户要求的成品，未经许可不上传或群发。

## 可选视频工程

仅在请求时核对 Node、HyperFrames、浏览器与中文字体。首次构建传 `--review`，调整已有可信工程时省略它。个人和单群完整版各八幕 40 秒，输出 1080×1920 全屏微信界面。核对 DOM 气泡和 SVG 图表按时间轴逐项出现，最后约 2 秒名片稳定可截图。3:4 封面单独使用 Canvas 海报渲染器。

```sh
python3 scripts/build_hyperframes_project.py --review work/personal/review.json --out-dir work/hf
python3 scripts/build_hyperframes_project.py --out-dir work/hf --swap-sticker slot=2 candidate=7
cd work/hf
npx hyperframes check --json
npx hyperframes snapshot --review --json
npx hyperframes snapshot --at 38 --no-end --keep --output frames
npx hyperframes snapshot poster/poster-3x4.html --at 0 --no-end --keep --output covers
```

群聊版的「特别榜单」可抽取第 17 秒，「群聊名片」可抽取第 38 秒。删幕后按工程的 `edit-guide.md` 核对时长。工程默认静音。需要翻页声时，给工程生成命令加 `--set-var page_sound=true`。指定配乐后不再添加翻页声。`--bgm` 只接收用户提供的已授权本地音频。需要成片时再运行 `npx hyperframes render --fps 30 --quality looks --output ../review.mp4`，核实画面、时长与音轨，不能以网页或单帧代替成片验收。
