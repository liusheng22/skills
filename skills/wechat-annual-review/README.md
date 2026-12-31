# 微信年度回顾

用本机年度统计生成可离线翻阅的单文件 HTML。先在手机样机里看完整回顾，再调整分享内容。每幕都能单独导出无机身 PNG。短片使用同一份脱敏数据和文案。

| 版本 | 内容 | 默认短片 |
| --- | --- | --- |
| [个人](references/personal-design.md) | 聊了多少、回复速度、聊天作息、私聊与群聊、都发了什么、常用短句、年度斗图、年度名片 | 8 幕，40 秒 |
| [单群](references/group-design.md) | 这一群人、摸鱼与刷屏、发言榜、特别榜单、接话搭档、复读与热词、都发了什么、群聊名片 | 8 幕，40 秒 |
| [群主](references/owner-design.md) | 群主驾到、权威与翻车、水群与守门、说话怪癖、群主关系网、神图与口头禅、群主述职卡 | 7 幕，35 秒 |

## 安装与本地试做

```sh
npx skills add liusheng22/skills --skill wechat-annual-review
```

也可直接使用本目录。网页构建只需要 Python 3.9 以上版本的标准库，导图需要现代浏览器。从本目录执行以下命令，使用新的输出文件夹，无需登录微信。

```sh
python3 scripts/extract_review_data.py --fixture tests/fixtures/personal-sample.json --offline --count-words --out-dir work/personal
python3 scripts/build_interactive_html.py --review work/personal/review.json --output work/personal.html
python3 scripts/extract_review_data.py --mode group --fixture tests/fixtures/group-sample.json --offline --out-dir work/group
python3 scripts/build_interactive_html.py --review work/group/review.json --output work/group.html
python3 scripts/extract_review_data.py --mode owner --fixture tests/fixtures/owner-sample.json --offline --out-dir work/owner
python3 scripts/build_interactive_html.py --review work/owner/review.json --output work/owner.html
```

浏览器打开 HTML 后可用目录、左右键和轻扫翻页。桌面呈现 393×852 逻辑内屏，窄屏隐藏机身。个人版和单群版均默认使用微信浅色模式（`light`），可在「分享设置」中一键切换深浅色。点开「导出分享海报」即可预览并下载 1080×1920 或 1080×1440 的 PNG。刷新页面后恢复生成时的设置。

- 个人版可改「年度标签」，语气可选「平实」「轻松」「极简」。开关有「隐藏消息总数」「隐藏深夜统计」「隐藏私聊与群聊」「隐藏常用短句」「隐藏撤回统计」「显示红包次数」。
- 群聊版可改「群标签」，语气可选「热闹」「平实」「极简」。开关有「隐藏消息总数」「显示上班摸鱼」「显示接话搭档」「隐藏群常用词」「隐藏撤回统计」「显示红包统计」。真实取数时会由本机脚本把真实群名与群友昵称写入同目录 `names.local.json`（不写入 `review.json`），网页与视频工程默认直接显示真实群名和昵称；网页右侧可一键开启「匿名显示（隐藏群名与昵称）」，对外分享纯匿名文件可加 `--anonymous`。

「发言榜」前五名依次叫头号话痨、全勤选手、接话很快、常来冒泡、捧场王，按发言条数排名。「特别榜单」按各项次数选出熬夜冠军、早起第一名、冷场救星、语音大户、斗图大户和资料搬运工。

个人版可以挑选 5 张表情包。换图时编号和次数一起更新，候选 0 表示清空。群聊版修改称呼后，所有页面和海报都会更新。关闭「显示接话搭档」会同步调整目录、页码和海报选择。两版都默认隐藏红包统计。

单群真实取数以指定年份、时区和 `--chat` 的报告为准。只有明确同意本地处理消息后才加 `--deep-group`，需要统计白名单短句时另加 `--count-words`。深度统计使用系统匿名管道，导出接口不兼容或数据不完整时保留基础报告。缺少统计依据的章节自动跳过。详见[单群设计](references/group-design.md)。

## 持久改稿和短片

两版新建视频工程都默认使用微信浅色模式（`light`）。生成 HTML 或视频工程时加 `--theme dark` 可指定深色模式。两版完整视频均为 1080×1920、30 帧/秒、40 秒。全屏微信聊天界面用 DOM 和 SVG 绘制，气泡、秒表、图表和表情分别按时间轴入场。最后一幕保留约 2 秒静止画面。删幕会自动重排时间。独立的 3:4 封面继续使用网页的 Canvas 海报绘制代码。

```sh
python3 scripts/build_interactive_html.py --review work/personal/review.json --output work/edited.html --set-var show_late_night=false --swap-sticker slot=2 candidate=7
python3 scripts/build_hyperframes_project.py --review work/personal/review.json --out-dir work/film
python3 scripts/build_hyperframes_project.py --out-dir work/film --set-var show_act4_social=false
cd work/film
npx hyperframes check --json
npx hyperframes snapshot --review --json
npx hyperframes render --fps 30 --quality looks --output ../review.mp4
npx hyperframes snapshot poster/poster-3x4.html --at 0 --no-end --keep --output covers
```

工程默认静音。需要翻页声时，给工程生成命令加 `--set-var page_sound=true`。指定配乐后不再添加翻页声。可选 `--bgm` 指向获准使用的本地音频。项目内的 `edit-guide.md` 说明了重新排版和抽帧命令。

## 数据边界与验证

先读 [隐私和数据契约](references/privacy-and-data.md)。网页不发送外部请求。分享时优先发核准后的 PNG，HTML 和工程包含未展示的统计与全部候选图。图片中的人脸、文字和其他像素信息需人工审查。

在仓库根目录运行 `python3 -m unittest discover -s skills/wechat-annual-review/tests -v`。测试只使用合成数据，用本技能的两份样例验证年报字段、隐私和文案。
