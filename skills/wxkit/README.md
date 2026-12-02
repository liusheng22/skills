# wxkit

微信 4.x 本地只读技能，适用于 macOS、Windows 和 Linux。使用 [wxkit v0.2.0 CLI](https://github.com/liusheng22/wxkit)。
A local, read-only skill for WeChat 4.x on macOS, Windows and Linux, powered by wxkit v0.2.0.

## 能力矩阵 / Capabilities

| 能力 / Area | 可执行的操作 / Operations |
| --- | --- |
| 账号与密钥 / Accounts and keys | 发现账号、分类计数、按库或范围校验、增量同步或本机 TSV 导入 / Discover accounts, count databases, verify, sync or import keys by scope or database. |
| 数据库 / Databases | 列库及 WAL 状态、查看表结构、导出含已提交 WAL 的明文快照 / Inspect databases, WAL metadata and schemas, or export a plaintext snapshot including committed WAL changes. |
| 通讯录 / Contacts | 搜人或群、按类型或标签筛选、列好友标签、群成员与群公告 / Resolve people and groups, filter by kind or label, list labels, members and announcements. |
| 会话与动态 / Sessions and feeds | 最近会话、未读计数与消息、跨会话新消息，可包含隐藏会话 / List recent sessions, unread counts and previews, or new messages across chats, optionally including hidden sessions. |
| 聊天记录 / History | 按时段分页、跨分片关键词搜索、导出 Markdown 或 JSONL / Page through history, search across shards, export Markdown or JSONL. |
| 统计 / Statistics | 会话与发言者排行、消息类型和 UTC 小时分布 / Rank chats and senders, inspect message types and UTC hourly activity. |
| 微信收藏夹 / Favorites | 按类型或时间浏览、关键词搜索、导出 Markdown 或 JSONL / Browse by type or date, search by keyword, export Markdown or JSONL. |
| 收藏表情 / Emoji | 提取 URL、分组或平铺下载、按固定清单跳过已有文件 / Extract URLs, download in batches or to one folder, resume from a saved list. |
| 综合分析 / Workflows | 每日简报、待回复与承诺追踪、联系人复盘、微信群精简防折叠摘要 / Daily briefing, reply and commitment tracking, contact review, compact group digest for reposting. |

## 三层按需读取 / Progressive disclosure

1. [技能入口 / Router](SKILL.md) — 首先加载，完成安全预检并选择命令或工作流。Start here for safety checks and routing.
2. [命令参考 / CLI reference](references/cli-reference.md) — 按需查参数、JSON 和三端排障。Consult for flags, output contracts and troubleshooting.
3. 每次只读匹配的一份流程。Open only the matching workflow. [简报 / Briefing](references/workflows/daily-briefing.md) · [待办 / Actions](references/workflows/action-tracker.md) · [联系人 / Dossier](references/workflows/contact-dossier.md) · [群摘要 / Group digest](references/workflows/group-summary.md)

## 安装 / Installation

先安装 CLI，再安装技能。Install the CLI first, then add the skill.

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
npx skills add liusheng22/skills --skill wxkit
```

微信数据在本机只读分析，不发消息。导出到 `xwechat_files` 外，明文密钥不打印、不复制、不上传。表情下载会访问对应图片 URL。
WeChat data is analyzed locally and read-only. The skill never sends messages. Exports stay outside `xwechat_files` and plaintext keys are never printed, copied or uploaded. Emoji downloads contact the image URLs.
