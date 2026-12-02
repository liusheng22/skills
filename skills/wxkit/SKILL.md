---
name: wxkit
description: >-
  本地只读操作微信 4.x 数据：查询聊天记录、查群聊、看最近会话、查联系人与群成员、搜聊天关键词、写防折叠群聊摘要或日报、导出聊天记录（Markdown/JSONL），以及提取收藏表情 URL、按 50 张分组导出表情包供导入飞书/企微/钉钉（支持断点续传）。
  Use for local read-only WeChat 4.x workflows via wxkit CLI: recent sessions, contacts, group members, chat history, keyword search, group digests, Markdown/JSONL chat exports, and favorite emoji URL extraction or batched sticker downloads.
---

# wxkit — 微信 4.x 本地只读工具箱

全程在本机只读分析微信数据。不发消息，不写微信原库，不打印、复制或上传明文密钥。任何输出文件或目录（包括符号链接解析后的路径）都必须位于 `xwechat_files` 之外。

## 1. 预检与缺钥处理

1. 检查 CLI：macOS / Linux 运行 `command -v wxkit`，Windows PowerShell 运行 `Get-Command wxkit`。未安装时提示用户按平台安装：
   - macOS / Linux：`curl -fsSL https://raw.githubusercontent.com/liusheng22/wxkit/main/scripts/install-wxkit.sh | bash`
   - Windows（cmd）：`curl -fsSL https://raw.githubusercontent.com/liusheng22/wxkit/main/scripts/install-wxkit.cmd -o "%TEMP%\install-wxkit.cmd" && "%TEMP%\install-wxkit.cmd"`
2. 若用户已提供表情 URL 清单文件且只需下载图片，可直接执行下表的清单导出命令，无需访问账号或密钥。
3. 运行 `wxkit accounts --json`。若有多个账号，请用户选择，后续每条访问账号的命令都带全局参数 `--wxid "<所选账号目录名>"`。
4. 按本次需求检查对应范围密钥状态：
   - 聊天/联系人/会话：`wxkit keys status --scope chat --json`
   - 收藏表情：`wxkit keys status --scope emoji --json`
5. 所需库为 `valid` 或 `plaintext` 即可直接查询；若为 `missing` 或 `stale`，引导用户在本机执行 `wxkit keys sync --scope chat`（或 `--scope emoji`）：
   - **macOS / Linux**：先完全退出微信，再运行命令，在 wxkit 启动的临时实例中登录（需要表情库时打开一次表情面板；需要历史消息分片时滚动对应聊天）。
   - **Windows**：保持微信运行并登录，命令直接扫描运行中的微信，无需退出（需要表情库时同步期间打开一次表情面板）。
6. 同步后复查 `wxkit keys status`；只汇报仍不可读的库及其影响，绝不读取或打印密钥文件。

## 2. 按意图执行命令

用户给出人名、备注或群名时，先查联系人（必要时查最近会话）拿到精确 `username` 再查询消息、群成员或导出；多个候选时列出显示名与 `username` 请用户确认，零匹配时请用户补充线索。

| 用户意图 | 命令 |
| --- | --- |
| 查联系人、定位某人或某个群 | `wxkit contacts search "<名称>" --limit 20 --json` |
| 列出群聊 | `wxkit contacts list --kind group --limit 20 --offset 0 --json` |
| 看最近会话与未读数 | `wxkit sessions list --limit 20 --offset 0 --json` |
| 查群成员 | `wxkit contacts members --chat "<username>" --json` |
| 查单聊/群聊最近记录 | `wxkit messages list --chat "<username>" --limit 50 --offset 0 --json` |
| 在聊天里搜关键词 | `wxkit messages search "<关键词>" --chat "<username>" --limit 20 --json`（跨会话搜省略 `--chat`） |
| 写群日报、生成发回群的精简摘要 | `wxkit messages list --chat "<username>" --since "<起点>" --until "<终点>" --limit 50 --offset 0 --json` |
| 导出聊天记录（Markdown / JSONL） | `wxkit messages export --chat "<username>" --format md --out "./聊天记录.md" --json`（或 `--format jsonl`） |
| 提取收藏表情 URL | `wxkit emoji urls --out "./emoji-urls.txt"`（需直接查看地址时用 `--print`） |
| 按 50 张分组导出表情（适配飞书/企微/钉钉） | `wxkit emoji export --group-size 50 --skip-existing --json --out-dir "./表情"` |
| 从固定清单导出或断点续传表情 | `wxkit emoji export --urls-file "./emoji-urls.txt" --out-dir "./表情" --group-size 50 --skip-existing --json` |
| 平铺导出表情到同一目录 | `wxkit emoji export --flat --out-dir "./平铺表情" --json` |

## 3. 范围控制与交付规范

- **时间与分页**：用户说“今天”“昨天”时按其时区生成带偏移的 RFC3339 起止时间（无时区日期按 UTC 解释，起止两端均包含）。`messages list` 默认返回最新一页（页内按时间正序），继续翻页时保持同一筛选条件递增 `--offset`。
- **结果核对**：消息 JSON 中的 `skipped_shards` 非空时须注明覆盖不完整。聊天导出后核对 `out`、`count` 与 `skipped_shards`，只汇报路径与条数，避免把整份记录贴回对话。
- **发回微信群的精简摘要**：仅当用户明确要生成可直接发回微信群的摘要时，读取 [群聊摘要格式](references/group-summary.md) 按其规范输出正文。
- **表情断点续传**：建议先导出固定 URL 清单再下载，重试时复用同一清单、目录与分组参数；下载完成后汇报 `out_dir`、`downloaded`、`skipped`、`failed`。
