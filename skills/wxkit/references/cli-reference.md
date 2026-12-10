# wxkit 命令参考

下表的命令均以 `wxkit` 开头。参数列中，方括号表示可选，尖括号表示必填值；等号后的数字或单词是默认值。布尔开关默认关闭。表中数组均指顶层 JSON 数组，单元素数组也要先取数组元素。导出文件的格式与命令回执分开处理。

## 全局参数

| 参数 | 用途 |
| --- | --- |
| `--wechat-data-dir <目录>` | 指向包含账号子目录的 `xwechat_files`。省略时由平台定位。 |
| `--wxid <账号目录名>` | 精确选择账号；从 `wxkit accounts --json` 的结果取值。 |
| `--no-interactive` | 多账号时要求显式选择。JSON 模式或非终端也不能弹出账号选择。 |
| `--wechat-bin <程序路径>` | 别名 `--wechat-app`。默认由平台决定；macOS 帮助显示系统应用目录下的 WeChat.app。离线查询无需启动微信。 |
| `--json` | 将正常结果写为 JSON；单独处理标准错误和退出码。 |
| `-h`、`--help` | 查看当前层帮助，也可用 `wxkit help <命令>`。 |
| `-V`、`--version` | 顶层版本查询。 |

## MCP 服务器

| 命令 | 参数 | 说明 |
| --- | --- | --- |
| `wxkit mcp` | 全局参数可用（如 `--wxid`、`--wechat-data-dir`） | 启动 MCP 服务器（stdio JSON-RPC）。在 Claude Desktop、Cursor、OpenCode 的 MCP 配置中写 `{"command":"wxkit","args":["mcp"]}`。 |
| 工具 | — | 15 个只读工具：`accounts`、`sessions_list`、`unread`、`new_messages`、`messages_list`、`messages_search`、`messages_context`、`messages_export`、`contacts_list`、`contacts_search`、`contacts_detail`、`stats`、`storage_summary`、`storage_chats`、`clean_plan`。清理只暴露只读预览，无删除操作。 |
| 超时 | `WXKIT_MCP_TIMEOUT_SECS` 环境变量 | 单次工具调用超时，默认 900 秒。 |
| 预热 | `WXKIT_MCP_WARMUP=0` 关闭 | 启动时后台预热 session/message/contact 库的明文快照（只写 stderr），首次消息类查询因此接近秒级。快照按源库大小/mtime/WAL 打戳，仅变化的库重建。 |

## 账号、密钥与数据库

`--scope` 可取 `all`、`chat`、`favorite`、`emoji`、`media`、`articles`。支持范围筛选的命令均默认 `all`。同时指定 `--db` 时，以它给出的 `db_storage` 内相对路径为准。

| 命令 | 专属参数 | 成功输出（`--json`） |
| --- | --- | --- |
| `wxkit accounts` | 无 | 数组，每项含 `wxid, total, categories`。分类计数含 contact、session、message、emoticon、favorite、other。 |
| `wxkit keys status` | [`--scope` 范围] [`--db` 相对路径] | 数组，每项含 `rel_path, status`。离线校验。 |
| `wxkit keys sync` | [`--scope` 范围] [`--db` 相对路径] [`--reuse-local` 或 `--from` 本机 TSV] [`--force`] [`--timeout` 秒=180] | 单元素数组，含 `wxid, selected, captured, pending, timed_out, log_file`。即使随后以失败退出也可能已有回执。 |
| `wxkit db list` | [`--scope` 范围] [`--db` 相对路径] | 数组，库元数据含 `rel_path, category, size_bytes, mtime_secs, wal_size_bytes, wal_mtime_secs, status`。 |
| `wxkit db schema` | `--db <相对路径>` | 数组，每表含 `table, columns`；列属性为 `cid, name, type, notnull, dflt_value, pk`。 |
| `wxkit db decrypt` | `--db <相对路径> --out <文件>` | 单元素数组，含 `rel_path, out`；写出包含已提交 WAL 的明文快照。 |

同步会跳过明文库与已有有效密钥的库。`--force` 重新处理已有效的密钥。`--reuse-local` 离线验证并复用同一账号已有的密钥。用户已有获授权的本机 TSV 时，可用 `--from` 指定文件。Agent 只使用状态与计数。明文快照和其他导出均须在 `xwechat_files` 外。

## 联系人、群与会话

| 命令 | 专属参数 | 成功输出（`--json`） |
| --- | --- | --- |
| `wxkit contacts list` | [`--kind` 类型=all] [`--label` 标签] [`--limit` 条数=50] [`--offset` 偏移=0] | 联系人数组。类型可取 all、person、group、official。 |
| `wxkit contacts search` | `<名称>` [`--limit` 条数=20] | 联系人数组。用来解析精确会话标识。 |
| `wxkit contacts detail` | `<名称或 username>` | 单个联系人详情。名称有歧义时先搜索并确定精确标识。 |
| `wxkit contacts members` | `--chat <群标识>` | 群成员数组，使用联系人字段。 |
| `wxkit contacts labels` | 无 | 数组，列含 `label_id, name, sort_order, contact_count`。 |
| `wxkit contacts announcement` | [`--chat` 群标识] [`--limit` 条数=50] | 省略群标识返回数组；指定群成功时返回单个公告对象，无记录时报错。 |
| `wxkit sessions list` | [`--limit` 条数=20] [`--offset` 偏移=0] [`--include-hidden`] | 会话数组。默认不含隐藏会话。 |

联系人列含 `username, display_name, remark, nick_name, alias, kind, is_group, member_count, labels`。公告列含 `username, display_name, announcement, editor_username, editor_name, publish_time`。会话列含 `username, display_name, kind, unread_count, is_hidden, summary, last_timestamp, sort_timestamp`。读取所需字段即可，表格显示列不限定 JSON 的全部字段。

## 消息、未读与统计

`--since`、`--until` 指定包含端点的时间范围。可传带偏移的 RFC3339 时间，或给无偏移日期和时间加 `--tz +08:00`（消息列表、搜索、导出、收藏列表和导出、统计支持）。省略偏移时使用 UTC。`--raw` 请求原始内容，默认关闭。聊天导出的 `--format` 接受 `md`、`jsonl` 或 `txt`，收藏导出支持 `md` 或 `jsonl`，均须指定 `--out`。

| 命令 | 专属参数 | 成功输出（`--json`） |
| --- | --- | --- |
| `wxkit messages list` | `--chat <会话>` [`--type` 类型，可重复] [`--since` 起点] [`--until` 终点] [`--raw`] [`--limit` 条数=50] [`--offset` 偏移=0] [`--desc`] | 结果对象，读取 `messages, skipped_shards`。默认取最新页，页内时间正序。降序用 `--desc`。 |
| `wxkit messages search` | `<关键词>`（指定 `--type` 或 `--sender` 时可省略） [`--chat` 会话，可重复] [`--sender` 发言人或 `@me`，可重复] [`--type` 类型，可重复] [`--since` 起点] [`--until` 终点] [`--tz` 偏移] [`--raw`] [`--limit` 条数=50] [`--cursor` 游标或 `--offset` 偏移] | 单对象，含 `messages, skipped_shards, has_more, next_cursor`。按时间降序。省略会话则跨会话搜索。 |
| `wxkit messages context` | `--chat <会话>`，`--server-id <ID>` 或 `--local-id <ID>` 二选一，[`--before` 条数=5] [`--after` 条数=5] [`--raw`] | 单对象，含目标 `anchor` 和 `before, after, skipped_shards`。 |
| `wxkit messages attachments` | `--chat <会话>`，`--server-id <ID>` 或 `--local-id <ID>` 二选一，可同时指定 `--file <定位结果里的相对路径> --out <目标文件>` | 单对象，含 `message, attachment, skipped_shards`。指定文件时复制并附 `export`，目标已存在则报错。 |
| `wxkit messages export` | `--chat <会话> --format <格式> --out <文件>` [`--since` 起点] [`--until` 终点] [`--raw`] [`--limit` 条数] | 单元素数组，含 `out, count, skipped_shards`。 |
| `wxkit unread` | [`--limit` 会话数=20] [`--messages-per-chat` 条数=5] [`--include-hidden`] [`--raw`] [`--scope` all=默认/unmuted/muted/aggregate] [`--notification-layout` macos/windows/windows-zero-muted/windows-one-muted/unknown] | 单个汇总对象，包含未读会话及其最近消息。`--scope` 按提醒状态筛选：unmuted=可确认未开免打扰，muted=可确认已开免打扰，aggregate=折叠群聊、公众号等聚合入口。汇总分别列出各分组未读计数；`messages_basis` 标注正文来源（本地未读 ID 或 `recent_preview` 最近消息）；查询失败的分片列在 `skipped_shards`。平台判定与口径细节见 wxkit 仓库 [docs/unread-scopes.md](https://github.com/liusheng22/wxkit/blob/main/docs/unread-scopes.md)。 |
| `wxkit new-messages` | [`--since` 起点] [`--hours` 小时=24] [`--limit-chats` 会话数=30] [`--messages-per-chat` 条数=20] [`--include-hidden`] [`--raw`] | 单个汇总对象；指定起点优先于小时数。只有起点筛选，无终点参数。 |
| `wxkit stats` | [`--chat` 会话] [`--since` 起点] [`--until` 终点] [`--top` 排行数=10] | 单个统计对象，覆盖会话、发送者、消息类型与 UTC 小时分布。 |

消息列表和搜索在 CLI 层把单次条数截到 500；消息与收藏导出未传条数时，CLI 不设条数截断。其他命令的表内数值是帮助给出的默认值；帮助与 CLI 入口未给出的内部上限不作保证。
消息字段可用 `create_time, chat_username, chat_name, sender_username, sender_name, is_self, msg_type, content, server_id, local_id`。请求原始内容时可读 `raw`。查找文件消息用 `--type file`，可省略关键词。用结果中的 `chat_username` 重开消息上下文，包括缺少通讯录匹配时返回的 `Msg_<哈希>` 形式。搜索翻页时保持范围、会话、发言人和类型等筛选不变，将 `next_cursor` 原样传给 `--cursor`。分片缺失或跳过要连同可读范围报告。

`attachments` 的 `candidate` 文件只匹配了文件名和大小。先核对证据和具体文件，再传回结果中的 `relative_path`。`--out` 指定微信数据目录外的新文件。回执保留归属状态和复制字节数。
`unread`、`new-messages` 和 `stats` 直接序列化领域层返回值，入口和帮助未列出完整键名。消费时先检查本次对象的实际键和嵌套形状，再取会话、统计及分片信息；缺字段不能按零处理。

## 微信收藏夹

| 命令 | 专属参数 | 成功输出（`--json`） |
| --- | --- | --- |
| `wxkit favorites list` | [`--kind` 类型=all] [`--since` 起点] [`--until` 终点] [`--raw`] [`--limit` 条数=30] [`--offset` 偏移=0] | 收藏条目数组。 |
| `wxkit favorites search` | `<关键词>` [`--limit` 条数=30] [`--raw`] | 收藏条目数组；关键词为位置参数。时间、来源和类型可在返回后核对。 |
| `wxkit favorites export` | `--format <格式> --out <文件>` [`--kind` 类型=all] [`--since` 起点] [`--until` 终点] [`--raw`] [`--limit` 条数] | 单元素数组，含 `out, count`。 |

收藏类型为 all、text、image、voice、video、link、article、file、location、other。
条目列含 `local_id, fav_type, type_code, update_time, from_username, from_name, chat_name, title, summary, url, source_name, tags`；`--raw` 可带 `raw_xml`。

## 公众号推送与正文归档

推送命令读取本机微信数据库。独立归档命令可以直接使用用户已选定的公开链接或已保存网页。

| 命令 | 常用参数 | 用途 |
| --- | --- | --- |
| `wxkit articles status` | 无 | 检查推送分片可读状态和覆盖范围。 |
| `wxkit articles accounts` / `wxkit articles list` | [`--account` 公众号] [`--keyword` 关键词] [`--since` 起点] [`--until` 终点] [`--limit` 条数] [`--offset` 偏移] | 汇总公众号或列出收到的推送。 |
| `wxkit articles export` | 同 `list`，另加 `--format <md 或 jsonl> --out <文件>` | 导出摘要和原文链接。 |
| `wxkit articles new` | [`--limit` 条数] [`--peek`] | 查看本机新增推送。`--peek` 保留上次读取位置。 |
| `wxkit articles fetch` | `--url <链接>` 可重复，或 `--urls-file <清单>`。可加 `--no-images` | 联网读取用户选定的公开正文，保存元数据和可用图片。 |
| `wxkit articles import-html` | `--file <HTML 文件> --url <原文链接>` | 离线导入普通浏览器另存的网页和旁边同名的 `_files` 文件夹。 |
| `wxkit articles search` | `<关键词>` [`--limit` 条数] | 离线搜索已归档正文和标题。 |
| `wxkit articles export-archive` | `--id <归档 ID>` 可重复，另加 `--out <目录>` | 导出正文和已归档的本地媒体。 |
| `wxkit articles usage` | 无 | 查看归档正文、媒体和元数据占用。 |

`fetch` 和 `import-html` 均支持 `--max-html-mib`（默认 8，范围 1–32）、`--max-images`（默认 48，范围 1–256）、`--max-image-mib`（默认 5，范围 1–20）和 `--max-total-image-mib`（默认 24，范围 1–96）。抓取或导入后核对正文与媒体覆盖。遇到访问验证时，可用普通浏览器另存已打开的正文并离线导入。导入保留本地可用的 JPEG、PNG、GIF、WebP，远程图片可能缺失。新版创建的部分归档保存补图信息。对同一原文 URL 重新运行 `fetch` 时可直接请求缺失图片，沿用已归档正文。旧归档缺少补图信息时可能重新获取原正文。

## 收藏表情

| 命令 | 专属参数 | 成功输出（`--json`） |
| --- | --- | --- |
| `wxkit emoji urls` | [`--out` 文件] [`--print`] | URL 数组，每项含 `url`，即使写了文件也如此。文件每行一个地址。 |
| `wxkit emoji export` | [`--urls-file` 清单] [`--out-dir` 目录] [`--group-size` 张数=50] [`--flat`] [`--concurrency` 并发数=6] [`--skip-existing`] [`--http-timeout` 秒=30] | 单元素数组，含 `out_dir, downloaded, skipped, failed`；有下载失败时随后以失败退出。 |

只保存清单时用 `wxkit emoji urls --out "./emoji-urls.txt"`。在非 JSON 模式下，未指定文件或使用 `--print` 会逐行打印 URL；仅指定文件会打印路径和条数。
下载默认从表情库读取 URL，输出到当前用户的 `Downloads/wxkit_emoji_<时间戳>`。`--flat` 优先于分组大小。复用相同清单、输出目录和分组参数，加 `--skip-existing` 续传；提供 `--urls-file` 的下载无需账号或密钥。

## 磁盘盘点与清理（storage / clean）

完整协议（确认与回滚纪律、排障）见[磁盘盘点与清理工作流](workflows/storage-cleanup.md)。`storage` 全程只读；`clean` 把文件移入隔离区，**唯一物理删除入口是 `clean gc --force`**。

`--kind` 组取值：`thumb`（img_thumb+thumb_m+video_thumb，可再生）、`img-hd`、`img-orig`、`rec`（rec_img/rec_video/rec_audio）、`video`、`cache`、`temp`、`migrate`、`business`。`file`/`rec_file`/`db_storage`/未知内容永不在候选。

| 命令 | 专属参数 | 成功输出（`--json`） |
| --- | --- | --- |
| `wxkit storage summary` | [`--media-only`] | 单对象：`totals{files,dirs,symlinks,logical_bytes,allocated_bytes,read_errors}, by_category, by_kind, chat_media_bytes, dedupe, attribution, db, unmatched_attach_dirs, layout_unknown`。dedupe 中 `already_shared_logical_bytes` 为共享逻辑计数，`reclaimable_if_deduped` 恒为 0。 |
| `wxkit storage chats` | [`--top` 条数=50] [`--media-only`] | 单对象：`chats[]` 含 `username, display_name, is_group, media_bytes, db_bytes, total_bytes`；`db_unavailable_shards` 非空时提示先同步。 |
| `wxkit storage files` | [`--kind` 组,逗号分隔] [`--chat`] [`--since`] [`--until`] [`--min-size`] [`--max-size`] [`--ext` 逗号分隔] [`--limit`=50] | 单对象：`total_files, total_bytes, shared_skipped, rows[]`（`rel, kind, size, date, chat_name`），`truncated`。 |
| `wxkit storage plan` | 无 | 单对象：`suggested / window_required / never_clean / unattributed` 各含字节数与说明。 |
| `wxkit storage snapshot` | 无 | 单对象：快照 `info`（id/wxid/created_at/files/logical_bytes/allocated_bytes_estimate/attributed_chats/read_errors/has_contacts/has_resource_index/shared_content_files）。 |
| `wxkit storage snapshots` | 无 | 单对象：`snapshots[]`（最新在前，含同上 info 字段）。 |
| `wxkit storage diff` | [`--from` id] [`--to` id] [`--top` 条数=50] | 单对象：`from/to, totals 变化(delta), by_kind 变化, chats[]（按绝对变化量排序，含 by_kind）, changed_chats, notes[]`。 |
| `wxkit clean plan` | [`--kind` 组] [`--chat` 可重复] [`--chat-kind '会话=类型'` 可重复] [`--protect 会话` 可重复] [`--before`] [`--since`] [`--min-size`] [`--max-size`] [`--ext`] [`--include-shared`] [`--allow-recent`] [`--allow-unverified-thumbs`] [`--details`] [`--save` 计划名] [`--preview` 行数=20] | 未 `--details`：单对象 `mode, plan?, groups, total_files, total_bytes, reclaimable_bytes, shared_skipped, summary{chats[], by_kind, unassigned, shared, skipped_by_reason, thumbnails_by_status, read_errors}`；`--details` 追加 `items[]`（含 `mtime_ns/ctime_ns/dev/ino/owners/original_status/replacement_rel`）与 `skipped[]`。`--save` 时含 `plan`。 |
| `wxkit clean apply` | `--plan <名>` [`--details`] [`--execute`] [`--yes`] [`--hash`] [`--quarantine-dir`] | 复核保存的清单：指纹不符/缺失/漂移的条目剔除（`plan-changed` 等）。`--execute` 后为 run 回执 + `plan` + `preflight_skipped_by_reason`。 |
| `wxkit clean resume` | `--batch <id>` [`--yes`] [`--quarantine-dir`] | 续跑 `running` 状态批次；回执同 run，`resumed:true`。 |
| `wxkit clean run` | 同 plan（无 `--save`）+ `--execute` [`--yes`] [`--hash`] [`--quarantine-dir`] | 未 `--execute`：同 plan 且 `mode:"dry-run"`；执行后单对象 `batch, moved, moved_bytes, isolated_bytes, released_bytes, resumed, reclaimable_bytes, skipped[], dirs_removed, quarantined_at, status:"done"`。 |
| `wxkit clean list` | [`--quarantine-dir`] | 批次数组：`batch, status, created_at, planned, planned_bytes, moved, moved_bytes`。 |
| `wxkit clean verify` | `--batch <id>` [`--full`] [`--quarantine-dir`] | 单对象：`entries, at_quarantine, bytes_in_quarantine, at_origin, missing, duplicated, size_mismatch, hash_mismatch`。 |
| `wxkit clean restore` | `--batch <id>` [`--path` 前缀] [`--quarantine-dir`] | 单对象：`status:"restored"/"restore-partial"/"restore-empty", restored, restored_bytes, noop_pending, conflicts, missing`。 |
| `wxkit clean gc` | `--older-than` 时长=30d 或 `--batch <id>`（可重复，二选一） [`--force`] [`--quarantine-dir`] | 未 `--force`：`candidates, batches[], isolated_bytes, force_required:true, released_bytes:0`；`--force`：`removed, count, failed[], batches[], isolated_bytes, released_bytes, volume_available_before/after_bytes`（释放量为卷净增量）。 |
| `wxkit clean export-files` | [`--chat`] [`--since`] [`--until`] [`--min-size`] [`--ext`] `--out <目录>` [`--limit`=10000] [`--preview`] | 单对象，含 `attribution, entries, entries_truncated, planned, planned_bytes, copied, copied_bytes, copy_failed, skipped`。按会话批量复制只采纳 `verified_path`。预览只列出范围与归属证据。 |

关键行为：

- 窗口类组（img-orig/rec/video/migrate/business）需要 `--chat`/`--chat-kind` 或 `--before`，否则报错；`--protect` 不视为范围限定。
- 执行守卫：微信完全退出（确认后、移动前各查一次）；无交互必须 `--yes`；>20GB 或 >20 万文件再次确认；执行期间账号加锁。
- 跳过原因：`recent-24h`、`shared-hardlink`、`shared-content`、`protected-chat`、`conflicting-chat`（目录归属与资源归因冲突）、`unassigned-chat`、`other-chat`、`no-local-original` / `replacement-also-selected` / `unrecognized-thumbnail`（缩略图无本地替代）、`vanished`、`cloud-placeholder`、`changed-since-plan`、`plan-changed`、`plan-missing-or-invalid`、`plan-no-longer-eligible`、`unsafe-source`、`unsafe-quarantine-path`、`quarantine-conflict`、`hash-failed`、`replacement-vanished`。`--include-shared` 解锁共享类，`--allow-unverified-thumbs` 解锁缩略图替代校验。
- 缩略图/视频封面默认要求本地存在原件或高清替代（同目录同资源名、非空、且不在本批被清理）。
- `--scope media` 覆盖 `message_resource.db`、`media_<N>.db`、`hardlink.db`、`message_fts.db`。资源库可读时，`storage` 和 `clean` 自动启用视频与聊天文件的会话归因。
- 图片按 `md5(用户名)` 目录与资源库 md5 双路归因；未命中资源走时间/大小路径。清理批次格式为 v2（清单含文件身份指纹），v1 批次仍可 verify/restore。

## 离线复用和故障恢复

| 现象 | 恢复或交付 |
| --- | --- |
| 未找到包含 db_storage 的账号 / 指定账号不存在 | 检查 `--wechat-data-dir` 指向账号目录的上级，重新列账号，用返回的目录名选择。 |
| 有多个账号，请使用 --wxid 指定账号 | 请用户选定一个账号，给后续每个读库命令带同一账号参数。 |
| missing / stale 或部分目标缺少可验证的密钥 | 用 `keys sync --scope <范围> --reuse-local --json`，再复查同一账号和范围的状态。`pending` 非零时按可读范围交付。 |
| 同步超时 | 查看 `timed_out` 和 `pending`。已验证记录会保存。 |
| 通讯录不可读 / 未找到群聊 | 检查 chat 范围与群标识；只能读会话时用精确标识，说明名称或标签缺失。 |
| 未找到该群的公告记录 | 核对群标识，说明当前本地库未找到公告。 |
| 消息返回 skipped_shards | 记录跳过的分片，核对所需范围的密钥状态。仍有缺口时按部分覆盖交付。 |
| 导出路径位于数据目录内 | 选择解析后位于源目录外的文件或目录，再运行导出。 |
| 部分表情导出失败 | 按回执报告成功、跳过、失败数，用同一清单和目录续传。 |
