---
name: wxkit
description: >-
  用 wxkit 查询微信 4.x 本地数据，包括聊天记录、未读消息、联系人、群聊、附件、收藏和公众号推送。适用于跨群搜索与分析、消息上下文、聊天导出、公众号正文归档，以及微信磁盘占用盘点和可回滚清理。
---

# wxkit · 微信 4.x

先完成预检。单项查询直接用轨道 A，需要归纳判断或指定交付格式时走轨道 B。

## 安全红线

- 微信数据分析 100% 本地只读，不发消息。
- 不通过电脑操作工具或其他界面自动化打开、查看或操作微信客户端。查询和验证使用本地只读数据或合成测试数据。
- 不写微信原库。所有输出路径（含符号链接的实际目标）必须在 `xwechat_files` 外。
- 不打印、复制或上传明文密钥，不要求用户粘贴密钥。

## 预检

1. 检查二进制。macOS / Linux 用 `command -v wxkit`，Windows PowerShell 用 `Get-Command wxkit`。未安装时给出对应安装命令。
   - macOS / Linux：`curl -fsSL https://raw.githubusercontent.com/liusheng22/wxkit/main/scripts/install-wxkit.sh | bash`
   - Windows（cmd）：`curl -fsSL https://raw.githubusercontent.com/liusheng22/wxkit/main/scripts/install-wxkit.cmd -o "%TEMP%\install-wxkit.cmd" && "%TEMP%\install-wxkit.cmd"`
2. 用 `wxkit accounts --json` 列账号。多账号请用户选定，后续读库命令均带 `--wxid "<账号目录名>"`。表情 URL 清单下载和独立的公众号归档操作可以跳过账号与密钥步骤。
3. 运行 `wxkit keys status --scope "<范围>" --json` 检查所需范围。聊天、联系人、统计用 `chat`，收藏用 `favorite`，收藏表情用 `emoji`，公众号推送用 `articles`，资源索引用 `media`。
4. 所需库为 `valid` 或 `plaintext` 即可读。遇到 `missing` 或 `stale`，使用 `wxkit keys sync --scope "<范围>" --reuse-local --json` 离线验证并复用同一账号已有的密钥，再复查原范围。仍有缺口时按可读范围继续，并报告待补库。若用户已有获授权的本机 TSV 密钥文件，可用 `--from <文件>` 离线导入。

## 轨道 A · 单项查询与导出

将占位符替换为实际值。路径示例假定当前目录在微信数据目录外。

| 意图 | 常用命令 |
| --- | --- |
| 未读会话及最近消息 | `wxkit unread --json` |
| 最近 24 小时的新消息 | `wxkit new-messages --hours 24 --json` |
| 定位人或群 | `wxkit contacts search "<名称>" --json` |
| 查看联系人详情 | `wxkit contacts detail "<username>" --json` |
| 列群聊或好友标签 | `wxkit contacts list --kind group --json` 或 `wxkit contacts labels --json` |
| 群成员或群公告 | `wxkit contacts members --chat "<username>" --json` 或 `wxkit contacts announcement --chat "<username>" --json` |
| 最近会话 | `wxkit sessions list --json` |
| 查聊天记录 | `wxkit messages list --chat "<username>" --json` |
| 搜聊天关键词 | `wxkit messages search "<关键词>" --json`，可重复传 `--chat "<username>"` 和 `--sender "<发言人>"` |
| 查群里发过的文件 | `wxkit messages search --chat "<username>" --type file --json` |
| 查看命中消息的前后文 | `wxkit messages context --chat "<username>" --server-id "<server_id>" --json` |
| 定位消息的本地附件 | `wxkit messages attachments --chat "<username>" --server-id "<server_id>" --json` |
| 核对并归档聊天文件 | [聊天文件归档](references/workflows/storage-cleanup.md#聊天文件归档) |
| 导出聊天记录 | `wxkit messages export --chat "<username>" --format md --out "./聊天.md" --json` |
| 聊天统计与排行 | `wxkit stats --top 10 --json`，单个会话加 `--chat "<username>"` |
| 浏览或搜索收藏 | `wxkit favorites list --json` 或 `wxkit favorites search "<关键词>" --json` |
| 导出收藏夹 | `wxkit favorites export --format jsonl --out "./收藏.jsonl" --json` |
| 查本机公众号推送 | `wxkit articles list --json`，需核对分片覆盖时用 `wxkit articles status --json` |
| 归档公众号正文 | 用户提供或选定原文链接后用 `wxkit articles fetch --url "<原文链接>" --json`，已有另存网页时用 `wxkit articles import-html --file "<HTML 文件>" --url "<原文链接>" --json` |
| 提取收藏表情地址 | `wxkit emoji urls --out "./emoji-urls.txt"` |
| 按 50 张分组下载或续传 | `wxkit emoji export --urls-file "./emoji-urls.txt" --out-dir "./表情" --group-size 50 --skip-existing --json` |
| 盘点磁盘占用（谁最占空间） | `wxkit storage summary --json`，排行加 `wxkit storage chats --top 20 --json` |
| 清理建议与预计释放 | `wxkit storage plan --json` |

聊天导出支持 `md`、`jsonl` 或 `txt`，收藏导出支持 `md` 或 `jsonl`。表情下载和公众号正文抓取只访问用户选定的链接。
需要库清单、表结构、快照、冷门参数、JSON 契约或排障时再读[完整 CLI 参考](references/cli-reference.md)。

磁盘占用与清理涉及写操作（隔离式移动），必须走专门工作流：
用户想**看占用/该清什么** → [磁盘盘点与清理](references/workflows/storage-cleanup.md)；**未明确要求清理时只盘点、不动手**。

## 轨道 B · 复合工作流

按本次交付物只读命中的一份 SOP，禁止一次性加载全部工作流。

| 用户需要的结果 | 读取 |
| --- | --- |
| 看每日微信简报，了解哪些事要先处理 | [每日简报](references/workflows/daily-briefing.md) |
| 盘点待我回复、我的承诺、待对方反馈 | [待回复与承诺追踪](references/workflows/action-tracker.md) |
| 会前或复联前了解与某人的往来 | [联系人往来复盘](references/workflows/contact-dossier.md) |
| 生成可直接发回微信群的精简防折叠摘要 | [群聊摘要](references/workflows/group-summary.md) |
| 对比多群议题、决定、待办和承诺，或追踪关键词 | [多群分析](references/workflows/multi-chat-analysis.md) |
| 盘点微信磁盘占用并安全清理（含确认与回滚协议） | [磁盘盘点与清理](references/workflows/storage-cleanup.md) |

## 交付前核对

- 模糊人名或群名先定位精确 `username`。多候选请用户确认，零匹配请补充线索。
- 按用户时区确定起止时间，用带偏移的 RFC3339。搜索下一页时保留筛选并用 `--cursor` 传入 `next_cursor`。消息列表仍用 `--offset`。
- 汇报 `skipped_shards` 及覆盖缺口。达到条数或会话上限时说明取样范围。
- 导出核对路径与条数，表情下载核对成功、跳过、失败数。仅引用必要短句，不把整份原始聊天记录贴回对话。
