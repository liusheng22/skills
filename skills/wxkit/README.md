# wxkit Agent Skill

[wxkit](https://github.com/liusheng22/wxkit) 是为 AI Agent 打造的微信工具箱。配套 Skill 让助手按你的要求查找消息、核对原话，把结果整理成简报、聊天存档或年度报告。

[wxkit](https://github.com/liusheng22/wxkit) is a WeChat toolkit for AI agents. This Skill helps your agent find messages, verify the context and prepare briefings, chat archives and annual reports.

## 可以直接问 Agent / Try asking

- 昨天哪些消息还需要我回复？把我已经答复的排除掉。
- 这周几个群里都聊过报价，最后确认的是哪一版？把原话和时间列出来。
- 把和小林的聊天按月存成网页，保留图片，告诉我哪些内容没读到。
- 哪几个群占用空间最多？只列清单，不移动文件。

[更多场景与提示词](https://github.com/liusheng22/wxkit/blob/main/docs/guides/prompts.md)

## 安装 / Installation

先安装 wxkit 命令行工具，再安装 Skill。MCP 可选，配置后助手能直接调用本机查询工具。版本和安装方式见[项目首页](https://github.com/liusheng22/wxkit)。

Install the wxkit CLI first, then the Skill. MCP is optional. See the [English setup guide](https://github.com/liusheng22/wxkit/blob/main/README.en.md#installation-and-agent-setup).

**macOS / Linux**

```sh
curl -fsSL https://raw.githubusercontent.com/liusheng22/wxkit/main/scripts/install-wxkit.sh | bash
```

**Windows（cmd）**

```cmd
curl -fsSL https://raw.githubusercontent.com/liusheng22/wxkit/main/scripts/install-wxkit.cmd -o "%TEMP%\install-wxkit.cmd" && "%TEMP%\install-wxkit.cmd"
```

**验证 CLI 并安装技能 / Verify the CLI and install the skill**

```sh
wxkit --version
npx skills add liusheng22/skills --skill wxkit -g
npx skills list -g
```

上面的 `-g` 表示为当前用户安装。请确认列表中有 wxkit。如果当前会话找不到它，检查安装时选择的 Agent 并新建会话。先运行 `wxkit accounts --json`，只有一个账号时用 `wxkit status --json`，多个账号时先选一个，再用 `wxkit status --wxid <账号目录名> --json` 检查。缺少密钥时先查看[操作风险](https://github.com/liusheng22/wxkit/blob/main/docs/guides/compatibility-and-risk.md)，不要把密钥贴给助手。

## 能做什么 / Workflows

| 需求 | 输出 |
| --- | --- |
| [每日简报](references/workflows/daily-briefing.md) · [待办追踪](references/workflows/action-tracker.md) | 需要回复的消息、答应过的事和仍待确认的问题 |
| [联系人往来](references/workflows/contact-dossier.md) · [群聊摘要](references/workflows/group-summary.md) · [多群分析](references/workflows/multi-chat-analysis.md) | 与某人的近期往来、各群的决定和相关原话 |
| [聊天导出与核验](references/workflows/chat-export.md) | 按月分页的气泡或时间线网页、文件核对清单、单独生成的脱敏副本 |
| [收藏与公众号文章](references/workflows/knowledge-base.md) | 收藏链接、离线文章和仍缺正文的清单 |
| [离线报告](references/workflows/annual-report.md) | 个人年度报告、单个好友或群聊的统计图表 |
| [磁盘占用与清理](references/workflows/storage-cleanup.md) | 按聊天列出文件大小，确认后才移动文件，永久删除前可还原 |

还可以查联系人、群成员、撤回通知和本机缓存的朋友圈，导出图片、表情和语音，汇总转账、文件与小程序。语音转写需本地解码器和识别模型。分页导出与脱敏脚本需要 Python 3.9 或更高版本。

## 年度报告 / Annual reports

[年度模板](references/workflows/annual-report.md#2-选择报告模板)可生成离线 HTML 和分享海报。默认使用带印章与账单的年度票据；想换风格，可以选择年轮画册、故事卡片、波普彩蛋，以及磁带、地铁、掌机或复古桌面。报告可以呈现季度与一周节奏、收发结构、回复时长、媒体类型和常用表情。单个聊天、自定义日期范围和详细分析使用仪表盘。需要词云时，可指定统计范围并查看抽样说明。可先看 [年度报告模板在线样例](https://github.com/liusheng22/wxkit/blob/main/docs/guides/annual-report-examples.md)。

年报默认从微信官方图床补齐常用表情。只想使用本机图片时，请明确告诉助手。页面上的隐私开关只隐藏显示内容，原 HTML 仍含统计数据和图片。分享前请核对导出的图片或脱敏副本。

完整个人年报默认包含语音往来、本人朋友圈缓存、收藏更新和文件统计，所有模板一致；也可以指定只查聊天或排除某项。故事版将这些内容做成正式插画卡片，掌机版纳入可切换屏幕，彩蛋版纳入抽取内容，复古桌面沿用窗口和记事本。朋友圈只反映桌面缓存，收藏按更新时间归类；语音暂不估算时长。缺失或读取失败会明确显示，不能当作零。仪表版在个人年度模式下展示；换风格不丢失数据维度。

朋友圈还可回顾本机记录中获赞最多、讨论最多的动态，以及经常互动的人。并列、缓存缺口会注明；互动榜默认显示化名，原始 HTML 保留入榜昵称。图表旁会呈现有统计依据的简短发现。

## 兼容性与隐私 / Compatibility and privacy

支持 macOS、Windows 和 Linux 上的桌面微信 4.x。查询只读取本机已有数据，无法恢复撤回原文。请将文件保存在 `xwechat_files` 外。客户端可能把结果发往模型服务。下载朋友圈媒体、抓取公众号正文或向 Webhook 发送消息内容前，先确认联网范围和接收方。

The Skill uses desktop WeChat 4.x data on macOS, Windows and Linux. Your agent may send results to a model provider. Ask for local images only to prevent sticker downloads in annual reports. Review exported files before sharing.

## 使用参考 / Reference

[Agent 使用说明](SKILL.md) · [命令、返回字段与常见问题](references/cli-reference.md) · [CLI examples in English](https://github.com/liusheng22/wxkit/blob/main/docs/reference/commands.en.md)

欢迎在 [Telegram 交流群](https://t.me/wxkit_community)分享提示词和使用经验。请用虚构示例代替真实聊天记录。
