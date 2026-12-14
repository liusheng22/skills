---
name: wxkit
description: >-
  用 wxkit 查询微信 4.x 本地聊天、未读、联系人、群聊、收藏、公众号和朋友圈。支持跨群分析、撤回审计、附件定位与图片解密、语音导出与转写、聊天和朋友圈离线画廊、年度与单聊离线 HTML 报告、转账与文件汇总、关系分析、消息监听、本地 HTTP 服务、磁盘盘点与可回滚清理。
---

# wxkit · 微信 4.x

先完成预检。单项查询直接用轨道 A，需要归纳判断或指定交付格式时走轨道 B。

## 安全红线

- 本地只读查询，不发微信消息。年报默认从微信官方图床补表情原图，聊天记录只在本机分析，绝不上传。其他下载或服务仅按用户要求启用。只有明确指定接收地址并授权发送消息内容时才用 `watch --webhook`。
- 不通过电脑操作工具或其他界面自动化打开、查看或操作微信客户端。查询和验证使用本地只读数据或合成测试数据。
- 不写微信原库。所有输出路径（含符号链接的实际目标）必须在 `xwechat_files` 外。
- 不打印、复制或上传明文密钥，不要求用户粘贴密钥。

## 预检

1. 检查二进制。macOS / Linux 用 `command -v wxkit`，Windows PowerShell 用 `Get-Command wxkit`。未安装时给出对应安装命令。
   - macOS / Linux：`curl -fsSL https://raw.githubusercontent.com/liusheng22/wxkit/main/scripts/install-wxkit.sh | bash`
   - Windows（cmd）：`curl -fsSL https://raw.githubusercontent.com/liusheng22/wxkit/main/scripts/install-wxkit.cmd -o "%TEMP%\install-wxkit.cmd" && "%TEMP%\install-wxkit.cmd"`
先运行 `wxkit status --json`，核对 `key_state`、`coverage` 和 `databases`。多账号时用 `wxkit accounts --json` 选择账号，随后带 `--wxid "<账号目录名>"` 重查。MCP 先用 `status`，除 `accounts` 外都可以传 `wxid` 覆盖默认账号。

- `ready` 表示所选库已就绪，继续查询。
- `partial_missing_keys` 表示还有有效密钥可复用。用 `wxkit keys sync --scope <范围> --reuse-local --json` 离线校验一次，复查仍有缺口时说明可读范围。
- `first_time_no_keys` 表示首次未初始化。经授权后在支持的平台运行 `wxkit keys sync`，或从已授权的本地文件用 `wxkit keys sync --from <文件.tsv>` 导入。
- `all_keys_expired` 表示已有密钥全部失效，按首次初始化流程重新获取或导入有效记录。首次和全部过期均跳过本地复用。同步后重新检查状态。

聊天、联系人和统计选 `chat`，语音与附件另查 `media`，收藏、表情、公众号、朋友圈对应 `favorite`、`emoji`、`articles`、`sns`。按需用 `status --scope <范围>`。独立归档和已有 URL 清单下载无需读库。

## MCP 工具

共 38 个。`accounts`、`clean_plan`、`contacts_announcements`、`contacts_detail`、`contacts_labels`、`contacts_list`、`contacts_members`、`contacts_search`、`extras_files`、`extras_mini`、`extras_money`、`favorites_list`、`favorites_search`、`index_status`、`messages_attachments`、`messages_context`、`messages_export`、`messages_list`、`messages_revoked`、`messages_search`、`mp_list`、`mp_search`、`new_messages`、`relations_awaiting`、`relations_bonds`、`sessions_list`、`sns_list`、`sns_notifications`、`sns_search`、`stats`、`stats_report`、`status`、`storage_chats`、`storage_diff`、`storage_files`、`storage_summary`、`unread`、`voice_status`。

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
| 解密已定位的图片 | `wxkit messages attachments --chat "<username>" --server-id "<server_id>" --file "<relative_path>" --out "./图片.jpg" --decrypt --json` |
| 撤回审计 | `wxkit messages revoked --with-meta --json`，可重复加 `--chat` |
| 本地消息索引 | `wxkit index status --json`、`wxkit index build`、`wxkit index clear`（删除本账号索引） |
| 核对并归档聊天文件 | [聊天文件归档](references/workflows/storage-cleanup.md#聊天文件归档) |
| 导出含本地图片的聊天记录 | `wxkit messages export --chat "<username>" --format html --with-media --out "./聊天.html" --json`，也支持 `md` |
| 增量追加聊天记录 | `wxkit messages export --chat "<username>" --format jsonl --incremental --append --out "./聊天.jsonl" --json`，也支持 `md`、`txt` |
| 离线解密图片 | `wxkit media decrypt --in "./图片.dat" --out "./图片.jpg" --json`，批量时输入、输出均为目录 |
| V2 图片密钥 | `wxkit media key derive`、`wxkit media key set --sample "<V2_DAT>"`、`wxkit media key status`、`wxkit media key clear` |
| 朋友圈动态与互动 | `wxkit sns list --with-comments --json`、`wxkit sns search "<关键词>" --json`、`wxkit sns notifications --json` |
| 下载朋友圈图片和 MP4 | `wxkit sns media --feed-id "<ID>" --out "./媒体" --json` |
| 导出朋友圈离线画廊 | `wxkit sns export --format html --media --out "./朋友圈.html" --json`，改用 `--format md` 可导出 Markdown |
| 聊天统计与排行 | `wxkit stats --top 10 --json`，单个会话加 `--chat "<username>"` |
| 年度或单会话客观统计 | `wxkit report --year 2026 --tz +08:00 --json`，单会话加 `--chat "<username>"`，去掉 `--json` 看终端摘要 |
| 总结话题、生成年度词云或提取口头禅 | 仅按用户要求，依照 [annual-report 工作流](references/workflows/annual-report.md) 在指定范围内抽样。词云写入 `word_cloud`，抽样说明写入 `word_cloud_scope` |
| 转账红包、文件、小程序 | `wxkit extras money --json`、`wxkit extras files --json`、`wxkit extras mini --json` |
| 待回复、承诺、互动趋势 | `wxkit relations awaiting --json`、`wxkit relations bonds --json`，由 Agent 核对原文和后续履约情况 |
| 监听新消息 | `wxkit watch --once`，首次默认建基线，去掉 `--once` 持续监听 |
| 导出与转写语音 | `wxkit voice export --chat "<username>" --out "./语音" --json`、`wxkit voice transcribe --chat "<username>" --model "<模型路径>" --json` |
| 本地只读服务 | `wxkit serve --bind 127.0.0.1:8765`，用 `GET /api/v1` 查看路由 |
| 浏览或搜索收藏 | `wxkit favorites list --json` 或 `wxkit favorites search "<关键词>" --json` |
| 导出收藏夹 | `wxkit favorites export --format jsonl --out "./收藏.jsonl" --json` |
| 查本机公众号推送 | `wxkit articles list --json`，需核对分片覆盖时用 `wxkit articles status --json` |
| 归档公众号正文 | 用户提供或选定原文链接后用 `wxkit articles fetch --url "<原文链接>" --json`，已有另存网页时用 `wxkit articles import-html --file "<HTML 文件>" --url "<原文链接>" --json` |
| 按 MD5 提取自定义表情 | `wxkit emoji extract --md5 "<MD5,MD5>" --out-dir "./表情" --json`，单独运行默认只查缓存，加 `--download` 优先补原图 |
| 提取收藏表情地址 | `wxkit emoji urls --out "./emoji-urls.txt"` |
| 按 50 张分组下载或续传 | `wxkit emoji export --urls-file "./emoji-urls.txt" --out-dir "./表情" --group-size 50 --skip-existing --json` |
| 盘点磁盘占用（谁最占空间） | `wxkit storage summary --json`，排行加 `wxkit storage chats --top 20 --json` |
| 清理建议与预计释放 | `wxkit storage plan --json` |

- 日期默认本机当前偏移，可用 `--tz` 指定。清理 `--before` 严格排除边界，日期表示当天零点。群成员默认 100 条，按 `has_more` 用 `--offset` 续页。清理明细默认 200 条，用 `--details-limit` 调整。
- `new-messages` 用 `total_chats_matched`、`total_messages_matched` 获取可读范围实际总数，按 `returned_chats` 增加 `--offset`，会话内截断另查消息列表。搜索、未读和新消息遇到 `truncated_by_bytes` 请缩小范围或调高 `--max-bytes` 再查。
- `messages search` 可复用 FTS 索引，`--content-only` 限正文，`--expand-forwarded` 展开合并转发。先查 `voice status`，批处理核对 `failed` 与 `skipped`。
- 朋友圈查询从 `items` 取结果，核对 `cache_status` 和 `warnings`。桌面微信只缓存本机浏览过的朋友圈。查不到时提示用户先在电脑微信打开朋友圈刷新。互动仅覆盖本机通知。
- 展示或导出朋友圈真实图片和 MP4 必须用 `sns media` 或 `sns export --media`，按上表指定输出路径。两者联网访问微信 CDN，自动用 ISAAC-64 解密并保存。不要用 `curl` 拼接 CDN URL。单条下载查逐项 `error`，画廊查 `media_failed`，连同同名 `_media` 目录交付。
- V2 聊天图片通常可从本机 `kvcomm` 零配置离线解密。必要时用 `wxkit media key derive` 校验并保存。聊天 HTML 仅支持全量，含图导出须保留 `_assets` 目录。
- `messages revoked` 默认同步并复用已有索引，无索引时直扫。反复查询可先 `wxkit index build`。撤回通知不含原文。
- `voice export` 默认将微信 SILK 导为 `.silk`。转 WAV 或转写须另装 `silk_v3_decoder` 等本地解码器，转写还需识别后端和模型。

需要库清单、表结构、快照、冷门参数、JSON 契约或排障时再读[完整 CLI 参考](references/cli-reference.md)。

磁盘盘点只读。隔离式清理会移动文件，必须走专门工作流。
用户想**看占用/该清什么** → [磁盘盘点与清理](references/workflows/storage-cleanup.md)；**未明确要求清理时只盘点、不动手**。

## 轨道 B · 复合工作流

按本次交付物只读命中的一份 SOP，禁止一次性加载全部工作流。

| 用户需要的结果 | 读取 |
| --- | --- |
| 生成年度或单会话离线 HTML、嵌入表情包 Top 5、播放故事或导出分享海报 | [离线聊天报告](references/workflows/annual-report.md) |
| 看每日微信简报，了解哪些事要先处理 | [每日简报](references/workflows/daily-briefing.md) |
| 盘点待我回复、我的承诺、待对方反馈 | [待回复与承诺追踪](references/workflows/action-tracker.md) |
| 会前或复联前了解与某人的往来 | [联系人往来复盘](references/workflows/contact-dossier.md) |
| 生成可直接发回微信群的精简防折叠摘要 | [群聊摘要](references/workflows/group-summary.md) |
| 对比多群议题、决定、待办和承诺，或追踪关键词 | [多群分析](references/workflows/multi-chat-analysis.md) |
| 盘点微信磁盘占用并安全清理（含确认与回滚协议） | [磁盘盘点与清理](references/workflows/storage-cleanup.md) |

## 交付前核对

- [年度模板](assets/templates/)默认选 `risograph-zine` 纪念票。按偏好选 `editorial-gallery` 画册、`dreamy-story` 卡片、`bold-wrapped` 波普或 `telemetry-dark` 仪表。单会话和自定义区间用仪表。
- 分别按收发与未知发送方、逐月、逐日核对总量。缺字段注明未核项。
- 年报取 `top_sent_stickers` 前五项，默认运行 `wxkit emoji extract --md5 "<MD5,MD5,...>" --out-dir "<临时目录>" --max-bytes 3145728 --download --json`。尽量保留动图，断网、原图不可用或超过 3 MiB 时自动回退本机缩略图，缺图保留排名和次数。仅当用户明确要求纯离线生成时去掉 `--download`。
- HTML 保留原始统计和内嵌图片。脱敏仅改变显示，交付前核对名称、图片及海报预览。
- 模糊人名或群名先定位精确 `username`。多候选请用户确认，零匹配请补充线索。
- 按用户时区确定起止时间，用带偏移的 RFC3339。搜索下一页时保留筛选并用 `--cursor` 传入 `next_cursor`。消息列表仍用 `--offset`。
- 汇报 `skipped_shards` 及覆盖缺口。达到条数或会话上限时说明取样范围。
- 导出核对路径与条数，表情下载核对成功、跳过、失败数。仅引用必要短句，不把整份原始聊天记录贴回对话。
