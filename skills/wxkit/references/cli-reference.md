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
| 工具 | 已安装版本以 `tools/list` 为准 | `accounts`、`clean_plan`、`contacts_announcements`、`contacts_detail`、`contacts_labels`、`contacts_list`、`contacts_members`、`contacts_search`、`extras_files`、`extras_mini`、`extras_money`、`favorites_list`、`favorites_search`、`index_status`、`messages_attachments`、`messages_context`、`messages_export`、`messages_list`、`messages_revoked`、`messages_search`、`messages_status`、`mp_list`、`mp_search`、`new_messages`、`relations_awaiting`、`relations_bonds`、`sessions_list`、`sns_list`、`sns_notifications`、`sns_search`、`spread_show`、`spread_top`、`stats`、`stats_report`、`status`、`storage_chats`、`storage_diff`、`storage_files`、`storage_summary`、`unread`、`voice_status`。 |
| 读写范围 | 微信源数据只读 | `messages_export` 写到微信目录外，默认 md。`stats_report` 只返回 JSON，`clean_plan` 只预览。朋友圈媒体下载和画廊导出仅用 CLI。 |
| 超时 | `WXKIT_MCP_TIMEOUT_SECS` 环境变量 | 单次工具调用超时，默认 900 秒。 |
| 预加载 | `WXKIT_MCP_WARMUP=0` 关闭 | 启动时在本机为会话、消息和联系人数据库生成明文副本，日志写入标准错误。 |

- 并发上限为 4，按请求 ID 匹配结果，可用 `notifications/cancelled` 取消。成功时也检查 `warnings` 或附加文本块。`messages_attachments` 只定位文件，不接受复制或解密参数。
- `initialize` 返回服务端支持的协议版本 `2024-11-05`。请求其他版本时也返回此版本，客户端须检查兼容性。以 `tools/list` 的输入 schema 为准，未知参数会被拒绝。
- `messages_export` 仅导出单会话，支持 md、jsonl、txt、html，强制不覆盖已有目标。含图、增量和原始字段导出用 CLI。`messages_revoked` 支持 `no_index`，无 `use_index`，已有索引时默认增量同步复用，无索引时直扫。管理索引用 CLI。
- `clean_plan` 使用 `chat_kinds` 数组及 `allow_recent`、`allow_unverified_thumbs` 布尔值，不能保存计划或执行清理。MCP 不提供监听、Webhook、HTTP 服务启动、语音转写或独立图片解密工具。客户端可能把结果发送给模型服务。

## 账号、密钥与数据库

`--scope` 可取 `all`（默认）、`chat`、`favorite`、`emoji`、`media`、`articles`、`sns`。`--db` 指定的 `db_storage` 相对路径优先。

未指定账号时用 `wxkit accounts --json` 或 MCP 的 `accounts` 列出账号，多账号先请用户选择。用 `wxkit status --json` 或 `status` 核对 `key_state`、`coverage` 和 `databases`。CLI 用 `--wxid` 指定账号，除 `accounts` 外的 MCP 工具均可传 `wxid`。仅检查安装时到此为止。

- `ready` 表示所选库通过首页检查，无需重新获取密钥，可以继续查询，但不能据此判断聊天记录是否完整。
- `no_databases` 表示所选范围没有数据库，先核对账号和范围。
- `incomplete_header` 表示有数据库不足一页。核对 `databases[].status`，这些库单独计入 `coverage.incomplete_header`，其余库分别计入 `coverage.readable` 和 `coverage.missing_or_stale`。说明可读范围，不能把文件不完整当作缺少密钥。
- `partial_missing_keys` 表示 wxkit 已保存同账号的有效密钥，但部分库仍缺少可验证的密钥。用 `wxkit keys sync --scope <范围> --reuse-local --json` 离线尝试复用一次，复查仍有缺口时说明可读范围。
- `first_time_no_keys` 表示 wxkit 尚未保存密钥。经授权后在支持的平台运行 `wxkit keys sync --json` 获取。用户已有获授权的本地 TSV 文件时，可用 `wxkit keys sync --from "/实际路径/keys.tsv" --json` 导入。
- `all_keys_expired` 表示已保存的密钥全部失效，按首次初始化流程重新获取或导入有效记录。

用户持有密钥文件，不代表 wxkit 已保存有效密钥。`--reuse-local` 只能复用 wxkit 已保存且仍有效的记录，不能完成首次初始化或代替文件导入。同步后复查同一账号和范围的 `status`。仍失败时结合 `captured`、`pending`、`timed_out` 和脱敏错误排查，不要反复执行同一命令。

| 命令 | 专属参数 | 成功输出（`--json`） |
| --- | --- | --- |
| `wxkit accounts` | 无 | 数组，每项含 `wxid, total, categories`。`message_shards` 为消息库数量，`last_db_change` 为数据库或 WAL 最近修改时间（Unix 秒），不能当作最后聊天时间。 |
| `wxkit status` | [`--scope` 范围] [`--db` 相对路径] | 单对象，含 `wxid, key_state, next_step, databases, coverage`。离线检查数据库首页和密钥覆盖。 |
| `wxkit keys status` | [`--scope` 范围] [`--db` 相对路径] | 数组，每项含 `rel_path, status`。离线校验。 |
| `wxkit keys sync` | [`--scope` 范围] [`--db` 相对路径] [`--reuse-local` 或 `--from` 本机 TSV] [`--force`] [`--timeout` 秒=180] | 单元素数组，含 `wxid, selected, captured, pending, timed_out, log_file`。即使随后以失败退出也可能已有回执。 |
| `wxkit db list` | [`--scope` 范围] [`--db` 相对路径] | 数组，库元数据含 `rel_path, category, size_bytes, mtime_secs, wal_size_bytes, wal_mtime_secs, status`。 |
| `wxkit db schema` | `--db <相对路径>` | 数组，每表含 `table, columns`；列属性为 `cid, name, type, notnull, dflt_value, pk`。 |
| `wxkit db decrypt` | `--db <相对路径> --out <文件>` | 单元素数组，含 `rel_path, out`；写出包含已提交 WAL 的明文快照。 |

同步会跳过明文库与已有有效密钥的库。`--force` 重新处理已有效的密钥。Agent 只使用状态与计数。明文快照和其他导出均须在 `xwechat_files` 外。

## 联系人、群与会话

| 命令 | 专属参数 | 成功输出（`--json`） |
| --- | --- | --- |
| `wxkit contacts list` | [`--kind` 类型=all] [`--label` 标签] [`--limit` 条数=50] [`--offset` 偏移=0] | 联系人数组。类型可取 all、person、group、official。 |
| `wxkit contacts search` | `<名称>` [`--limit` 条数=20] | 联系人数组。用来解析精确会话标识。 |
| `wxkit contacts detail` | `<名称或 username>` | 单个联系人详情。名称有歧义时先搜索并确定精确标识。 |
| `wxkit contacts members` | `--chat <群标识>` | `--limit` 默认 100，`--offset` 默认 0。读取 `members, total_members, returned, has_more`。 |
| `wxkit contacts labels` | 无 | 数组，列含 `label_id, name, sort_order, contact_count`。 |
| `wxkit contacts announcement` | [`--chat` 群标识] [`--limit` 条数=50] | 省略群标识返回数组；指定群成功时返回单个公告对象，无记录时报错。 |
| `wxkit sessions list` | [`--limit` 条数=20] [`--offset` 偏移=0] [`--include-hidden`] | 会话数组。默认不含隐藏会话。 |

联系人列含 `username, display_name, remark, nick_name, alias, kind, is_group, member_count, labels`。公告列含 `username, display_name, announcement, editor_username, editor_name, publish_time`。会话列含 `username, display_name, kind, unread_count, is_hidden, summary, last_timestamp, sort_timestamp`。读取所需字段即可，表格显示列不限定 JSON 的全部字段。

## 消息、未读与统计

下文“时间范围”指可选的 `--since`、`--until`、`--tz`。起止均含端点，支持 Unix 秒、RFC3339、日期和日期时间。截止日期包含当天。无偏移时间默认本机当前偏移，可用 `--tz +08:00` 覆盖。`--raw` 附带原始内容。

| 命令 | 专属参数 | 成功输出（`--json`） |
| --- | --- | --- |
| `wxkit messages status` | [`--chat <会话>`] [`--deep`] | `total, failed, readable, shards`。默认只校验数据库第一页，`readable` 为 `null`。指定会话自动深查。逐分片看 `stage, key_status, status, reason, page`，`empty` 表示空表，`no_match` 表示没找到目标表。`row_count, first_time, last_time` 为去重前的行数和 Unix 秒。深查时 `decode_errors` 统计正文解码异常。`incomplete_header` 表示分片不足一页。 |
| `wxkit messages list` | `--chat <会话>` [`--type` 类型，可重复] [时间范围] [`--raw`] [`--limit`=50] [`--offset`=0] [`--desc`] | 对象含 `messages, skipped_shards`。默认取最新页，页内正序，`--desc` 倒序。 |
| `wxkit messages search` | `<关键词>`（指定 `--type` 或 `--sender` 时可省略） [`--chat` 会话，可重复] [`--sender` 发言人或 `@me`，可重复] [`--type` 类型，可重复] [`--since` 起点] [`--until` 终点] [`--tz` 偏移] [`--raw`] [`--limit` 条数=50] [`--cursor` 游标或 `--offset` 偏移] | 单对象，含 `messages, skipped_shards, has_more, next_cursor`。按时间降序。省略会话则跨会话搜索。 |
| `wxkit messages context` | `--chat <会话>`，`--server-id <ID>` 或 `--local-id <ID>` 二选一，[`--before` 条数=5] [`--after` 条数=5] [`--raw`] | 单对象，含目标 `anchor` 和 `before, after, skipped_shards`。 |
| `wxkit messages revoked` | [`--chat` 可重复] [时间范围] [`--limit`=20，最多 100] [`--before`=5] [`--after`=3] [`--with-meta`] [`--no-index` 或 `--use-index`] | 默认数组，每项含 `chat, time, sender, notice, detail`，结构化上下文在 `detail`。加 `--with-meta` 或有跳过分片时返回对象 `{notices, skipped_shards}`。 |
| `wxkit messages attachments` | `--chat <会话>`，`--server-id <ID>` 或 `--local-id <ID>` 二选一，[`--file <相对路径> --out <新文件>` [`--decrypt` [`--aes-key`] [`--xor-key`]]] | 对象含 `message, attachment, skipped_shards`。复制时增加 `export`，含 `path, relative_path, bytes, status`，解密后增加 `decrypted_format, image_type`。 |
| `wxkit messages export` | `--chat <会话> --format <md/jsonl/txt/html> --out <文件>` [`--no-overwrite`] [时间范围] [`--raw`] [`--limit`] [`--with-media` [`--aes-key`] [`--xor-key`]] [`--incremental` [`--state` 名称] [`--append` [`--resume`] [`--retry-media`]] [`--reset-checkpoint`]] [`--progress`] | HTML、带媒体或增量返回对象，其他返回单元素数组。回执含 `out, count, exported, exported_total, incremental, checkpoint_updated, skipped_shards` 和媒体计数。 |
| `wxkit unread` | [`--limit` 会话数=20] [`--messages-per-chat` 条数=5] [`--include-hidden`] [`--raw`] [`--scope` all=默认/unmuted/muted/aggregate] [`--notification-layout` macos/windows/windows-zero-muted/windows-one-muted/unknown] | 单个汇总对象，包含未读会话及其最近消息。`--scope` 按提醒状态筛选：unmuted=可确认未开免打扰，muted=可确认已开免打扰，aggregate=折叠群聊、公众号等聚合入口。汇总分别列出各分组未读计数；`messages_basis` 标注正文来源（本地未读 ID 或 `recent_preview` 最近消息）；查询失败的分片列在 `skipped_shards`。平台判定与口径细节见 wxkit 仓库 [docs/reference/unread-scopes.md](https://github.com/liusheng22/wxkit/blob/main/docs/reference/unread-scopes.md)。 |
| `wxkit new-messages` | [时间范围] [`--hours`=24] [`--offset`=0] [`--limit-chats`=30] [`--messages-per-chat`=20] [`--include-hidden`] [`--raw`] | `total_chats_matched` 和 `total_messages_matched` 是可读范围内分页前总数。`has_more` 为真时固定时间窗，按 `returned_chats` 增加会话偏移。每个会话检查 `total_messages, returned_messages, truncated`。 |
| `wxkit stats` | [`--chat` 会话] [时间范围] [`--top`=10] | 对象含会话、发送者、消息类型与 所选时区的小时分布。 |

搜索可复用 `index build --with-fts` 建立的 FTS 索引，`--no-index` 直扫，`--content-only` 仅匹配可见正文。列表与搜索用 `--expand-forwarded` 展开全部合并转发，默认预览前三项。`--type` 接受 chat_history/chat-history 和 red_packet/red-packet。搜索、未读和新消息的 `--max-bytes` 默认 262144，遇到 `truncated_by_bytes` 缩小范围重查，避免遗漏被省略的正文。

消息列表和搜索在 CLI 层把单次条数截到 500；消息与收藏导出未传条数时，CLI 不设条数截断。其他命令的表内数值是帮助给出的默认值；帮助与 CLI 入口未给出的内部上限不作保证。
消息字段可用 `create_time, chat_username, chat_name, sender_username, sender_name, is_self, msg_type, content, server_id, local_id`。请求原始内容时可读 `raw`。查找文件消息用 `--type file`，可省略关键词。用结果中的 `chat_username` 重开消息上下文，包括缺少通讯录匹配时返回的 `Msg_<哈希>` 形式。搜索翻页时保持范围、会话、发言人和类型等筛选不变，将 `next_cursor` 原样传给 `--cursor`。分片缺失或跳过要连同可读范围报告。

- 查询撤回通知时默认同步已有索引，无索引时直扫。`--no-index` 强制直扫，`--use-index` 可新建索引。`sender_hint` 是线索，微信 4.x 通知无法恢复原文。
- 附件 `candidate` 只匹配名称和大小。核对后把 `attachment.files[].relative_path` 传给 `--file`，`--out` 必须是新文件。仅解密所选图片时加 `--decrypt`。
- `truncated` 表示条数上限截断。`messages_complete` 仅针对本次筛选或增量范围，要求未截断且 `skipped_shards` 为空。媒体另计。JSONL 媒体行含 `media.type, media.status`。`available` 时有 `relative_path, is_thumbnail`，路径相对导出文件所在目录。失败值为 `missing_file, missing_key, db_unavailable, decode_error`。
- 视频号作品用 `--type video-channel`，直播用 `--type video-channel-live`。按实际返回读取 `meta` 中的作者、描述、作品 `feed_id`、直播 `live_id`、`object_nonce_id` 等字段。标识保留字符串，避免长整数丢失精度。作品的 `duration_secs, width, height` 对应第一项媒体。仅在用户明确要求本机核验原始 XML 时加 `--raw`，其中可能含访问凭据。小程序卡片可返回 `meta.app_id, username, name, title`。
- `--with-media` 支持 HTML、Markdown 和 JSONL，将图片、视频和语音写到同名 `_assets` 目录。图片依次选原图、高清、缩略图，降级核对 `degraded_media_count`。回执含 `tz`，增量为 `incremental_mode=append_only`。核对 `media_exported, media_missing` 及细分的 `media_missing_file, media_missing_key, media_db_unavailable, media_decode_errors`。
- `--no-overwrite` 拒绝写入已有目标。HTML 仅支持完整导出，md、jsonl、txt 可用 `--incremental --append` 追加。首次结果为空也会创建文件和检查点。以后保持账号、会话、格式、路径、时区、时间范围、`--raw` 与 `--with-media` 一致。`--reset-checkpoint` 会重写目标，改变条件时优先换新路径。
- `--progress` 把进度写到标准错误。`--resume` 需同时指定 `--incremental --append`，每 8,192 条保存一次，不能与 `--no-overwrite` 或 `--reset-checkpoint` 并用。中断后按原参数重跑。`file_sha256` 对应整个输出文件。
- `decode_error_count` 是本次写入的正文解码异常条数，`decode_error_total` 是文件累计异常条数。旧检查点可能返回 `null`。缺少计数时不可推断为零。媒体解码异常看 `media_decode_errors`。
- 仅初次就带 `--with-media` 的增量 JSONL 可在追加时加 `--retry-media`，不能同时指定 `--no-overwrite` 或 `--reset-checkpoint`。`media_retried`、`media_recovered`、`media_still_missing` 分别是旧记录重试、补回、仍缺的数量。`media_missing` 只计本次新增记录。使用前通过 `wxkit messages export --help` 核实本机支持的选项。
- 新版增量导出按已交付的消息标识检查历史补录，低编号新记录追加在文件末尾。旧 JSONL 检查点可从原文件恢复标识，旧 MD、TXT 检查点优先换新路径重建。已有消息的编辑和删除不会同步到追加文件。见[聊天导出与核验](workflows/chat-export.md)。
- 消息分片部分失败时，查看同次结果的 `shard_errors[].shard, stage, reason, retryable`，页认证失败还有 `page`。持续写入时可见 `source_changed`，缺密钥和过期分别为 `missing_key`、`stale_key`。全部失败时用 `messages status --deep` 查原因。索引构建单独看 `unreadable_shards`，其 `skipped_shards` 是复用的分片数量。
- MCP `messages_export` 只写新文件，携带媒体、恢复检查点及追加走 CLI。MCP 的消息查询、诊断与统计沿用 CLI 的分片结果。
`unread`、`new-messages` 和 `stats` 直接序列化领域层返回值，入口和帮助未列出完整键名。消费时先检查本次对象的实际键和嵌套形状，再取会话、统计及分片信息；缺字段不能按零处理。

## 图片解密

| 命令 | 专属参数 | 成功输出（`--json`） |
| --- | --- | --- |
| `wxkit media decrypt` | `--in <文件或目录> --out <文件或目录>` [`--aes-key`] [`--xor-key`] [`--overwrite`] | 数组含 `input, path, format, image_type, bytes`。单图指定文件，批量递归处理 .dat 和无扩展名 V1/V2，输出到输入目录外。 |
| `wxkit media key derive` | [`--sample` V2_DAT] | 从本机 kvcomm 派生，自动查找或使用指定样本，验证后按账号保存。 |
| `wxkit media key set` | `--sample <V2_DAT>` [`--aes-key`] [`--xor-key`] | 用样本离线验证后保存，失败保留旧记录。 |
| `wxkit media key status` / `wxkit media key clear` | 无 | 查看或清除当前账号记录。`record_integrity_ok` 只验证本地记录。status 可传当前账号 `--sample <V2_DAT>`，未实测时 `sample_verified` 为 null。 |

独立解密无需数据库密钥。V2 优先用 `--aes-key`，其次用 `WXKIT_IMAGE_AES_KEY`。两者都未设置时，按账号尝试已保存记录和本机 `kvcomm` 候选，自动派生不保存。多账号用 `--wxid`。AES 为 16 字节 ASCII 或 32 位十六进制，建议用环境变量。`--xor-key` 为两位十六进制。单图上限 256 MiB。

## 朋友圈

仅能查询桌面微信已浏览的缓存。list、search、notifications 均返回 `items` 和 `cache_status`，后者含 `sns_db_mtime, latest_feed_time, xml_error_count, skipped_notification_tables, freshness_note`。空结果先看缓存范围，提示用户在电脑微信打开朋友圈刷新。互动只覆盖本机通知。

| 命令 | 专属参数 | 成功输出（`--json`） |
| --- | --- | --- |
| `wxkit sns list` | [`--user` 微信 ID 或名称] [时间范围] [`--limit`=30] [`--offset`=0] [`--raw`] [`--with-comments`] | `items` 倒序数组含 `feed_id, username, display_name, create_time, text, link_title, link_url, media, location, app_name`，可附 `raw` 原始 XML 和 `comments`。 |
| `wxkit sns search` | `<关键词>`，其余同 list | 匹配正文、链接和媒体说明，结构同 list。 |
| `wxkit sns notifications` | [`--kind` all/like/comment，默认 all] [时间范围] [`--limit`=50] [`--offset`=0] | `items` 数组含 `kind, create_time, feed_id, feed_id_u64, from_nickname, to_nickname, reply_to, del_status, content`。用字符串 `feed_id_u64` 关联动态的 `feed_id`，避免大整数精度损失。 |
| `wxkit sns media` | `--feed-id <ID> --out <目录>` [`--thumb`] [`--overwrite`] | 逐项数组含 `feed_id, degraded_to_thumb, primary_error, index, live_video, path, format, decrypted, bytes, skipped_external, error`，默认不覆盖同名文件。 |
| `wxkit sns export` | `--format <html/md/jsonl> --out <文件>` [`--user`] [时间范围] [`--limit`] [`--raw`] [`--with-comments`] [`--media` [`--thumb`]] | 对象含 `out, count, format, media_saved, media_decrypted, media_failed, media_skipped_external, media_items, xml_errors, skipped_notification_tables`。默认全量，覆盖同名目标，无 `--overwrite` 开关。HTML 默认含互动，只有 JSONL 保留 `raw`。 |

LivePhoto 实况视频单独保存，回执标记 `live_video`。微信媒体 CDN 白名单之外的链接跳过并标记 `skipped_external`，`sns export` 用 `media_skipped_external` 汇总，不计入 `media_failed`。真实图片和 MP4 用 `sns media` 或 `sns export --media` 联网访问微信 CDN，自动执行 ISAAC-64 解密。不要用 `curl` 拼 URL。最多 4 并发，429 或 5xx 退避重试，主图失败尝试不同的可信缩略图。`--thumb` 优先缩略图。含评论的 HTML 和 Markdown 保留回复对象与删除标记。单项上限 64 MiB，链接可能失效，检查逐项 `error`。HTML 和 Markdown 引用同名 `_media` 目录，JSONL 在媒体项记录 `local_path`。

## 报表、汇总和关系分析

以下均返回对象，核对 `skipped_shards`。`report` 和 `extras` 支持时间范围，默认本机当前偏移。`extras` 共用 [`--chat` 可重复] [`--top`=20] [`--limit`=50]，分别限制排行与明细，返回 `count, sent, received, by_chat, details` 等。

| 命令 | 参数与口径 | 主要 JSON 字段 |
| --- | --- | --- |
| `wxkit report` | [`--chat`] [`--year` 四位年份] [时间范围] [`--top`=15]。年份与起止互斥，`--tz` 决定日期和分桶 | `total_messages, sent, received, send_ratio, active_days, longest_streak_days, night_owl_ratio, peak_day, peak_hour, peak_weekday, peak_month, monthly, hourly, heatmap, by_type, top_emojis`，全局 `top_chats` 或单会话 `top_senders`。 |
| `wxkit extras money` | 转账按交易号归并，金额按分统计，实际收支以账单为准 | `event_count, transfer_count, red_packet_count, total_amount_fen, amount_unknown_count, red_packet_amount_unknown_ratio, by_month` |
| `wxkit extras files` | 文件与聊天记录卡片 | `total_bytes, by_ext, by_sender, largest_files, chat_history_cards` |
| `wxkit extras mini` | 小程序分享，另计缺少名称和有效账号的记录 | `by_app, by_sender, skipped_unnamed_count` |

默认输出终端摘要。`wxkit report --year 2026 --tz +08:00 --json` 输出纯 JSON，交给[离线报告工作流](workflows/annual-report.md)生成 HTML。`top_emojis` 按 `text` 消息中方括号标签的出现次数排名（标签内 1 至 6 个字符，排除空白、正斜杠和反斜杠），与消息类型 `emoji` 分开统计。`peak_hour` 为 0 至 23 时，`peak_weekday` 从周一（1）到周日（7），均带 `count`。峰值月含 `month, total, sent, received, unknown_sender`。总量按 `sent + received + unknown_sender == total_messages` 对账。无消息时各峰值为 `null`，`send_ratio` 为 0。

自定义表情按本人发送量统计。`sent_sticker_total` 是次数，`sent_sticker_unique` 是款数，`top_sent_stickers` 每项含 `md5, count`。用 `wxkit emoji extract` 为前五项补充 `mime, data_uri`，缺图保留次数。在[离线报告工作流](workflows/annual-report.md)选择模板，默认 `risograph-zine`，另选 `editorial-gallery`、`dreamy-story`、`bold-wrapped` 或 `telemetry-dark`。

`report` 只返回客观统计。用户要求总结话题或口头禅时，Agent 按[离线报告工作流](workflows/annual-report.md)另行抽样读取消息，注明样本范围。

回复仅计同会话四小时内的换边。`median_reply_minutes, avg_reply_minutes` 为双向统计。`self_reply_*`、`other_reply_*`、`direct_self_reply_*` 分别统计本人、对方、私聊本人回复的中位数、均值和样本数。

`relations` 共用 [`--as-of` 截止时间，默认当前] [`--tz` 默认本机当前偏移]。对象含 `as_of, count, items, skipped_shards`，`count` 为截断前总数。窗口天数至少 1。

| 命令 | 专属参数 | 判断依据 |
| --- | --- | --- |
| `wxkit relations awaiting` | [`--days`=30] [`--include-groups`] [`--include-muted`] [`--notification-layout` 同 unread] [`--limit`=30] | 默认排除群和已知免打扰。查看 `waiting_hours, sender_role, snippet` 和顶层 `mute_unknown_count`。 |
| `wxkit relations bonds` | [`--recent-days`=30] [`--baseline-days`=90] [`--min-messages`=3] [`--include-groups`] [`--sort` change-asc/change-desc/active/last-time，默认 change-asc] [`--limit`=30] | 比较 `recent_per_day, baseline_per_day`，查看 `recent_distribution, baseline_distribution, change_ratio`。顶层 `filtered_low_volume_count` 为两期合计未达门槛的会话数。 |

末条消息与互动量只提供候选，是否提问、承诺、办结由 Agent 用上下文及后续消息复核。

## 索引、监听与本地服务

| 命令 | 参数 | 输出与注意事项 |
| --- | --- | --- |
| `wxkit index status` | 无 | 对象含 `exists, path`，可读时查看 `shard_count, row_count, fts_enabled` 和缺失、过期分片 `missing_shards, stale_shards`。忙时可能仅返回 `exists, busy, path`。 |
| `wxkit index build` | [`--rebuild`] [`--with-fts`] | 默认增量同步，可重建或启用全文索引。`rebuilt_shards, skipped_shards, removed_shards` 为计数，`skipped_shards` 指未变化的分片，`unreadable_shards` 列不可读路径。索引包含消息正文。 |
| `wxkit index clear` | 无 | 只清除当前账号的消息索引，返回 `{cleared, path}`。 |
| `wxkit watch` | [`--chat` 可重复] [`--since`] [`--tz`] [`--interval-ms`=1000，最低 200] [`--state`=default] [`--format` ndjson/sse/text，默认 ndjson] [`--once`] [`--max-events`] [`--timeout-secs`] [`--raw`] [`--peek`] [`--webhook` URL] | NDJSON 每行、SSE 每个 data 含 `event, wxid, chat_username, chat_name, message`，`event` 为 `message`。`--once` 只轮询一次，`--peek` 不保存进度。 |
| `wxkit serve` | [`--bind`=127.0.0.1:8765] [`--token`] [`--allow-remote`] [`--allow-cors` [`--cors-origin`]] | 启动只读 HTTP 服务。端口被占用或想让系统自动分配端口时，可传 `--bind 127.0.0.1:0`。`GET /api/v1` 返回 `routes[]`，含 `method, path, params`。`GET /api/v1/events` 输出 SSE。 |

监听首次默认建立基线，`--since` 仅用于新状态。中断可能重复，接收端应去重。只在明确授权时向指定 `--webhook` POST 事件，投递最多尝试 3 次，失败后停止并保留失败消息供重跑。非回环监听需 `--allow-remote` 和令牌，跨域也要令牌。建议通过 `WXKIT_HTTP_TOKEN` 设置 Bearer 令牌。启用跨域后默认允许所有来源，可限定为不含路径的 HTTP(S) 来源。

HTTP 默认回环、未配置令牌时免鉴权。`--allow-remote` 或 `--allow-cors` 均要求令牌。明文 HTTP 请限制在可信连接内。仅 SSE 支持查询参数 `token`，可能进入日志和历史，优先用 Authorization 请求头。

`GET /api/v1/clean/plan` 仅预览。可重复传 `chat_kind`（值为 `会话=thumb,img-hd`），支持布尔参数 `allow_recent` 和 `allow_unverified_thumbs`。候选和跳过明细合计最多 1,000 条，检查 `details_truncated`。HTTP 错误体为 `error.code/message/hint`，参数错误返回 400，未找到会话或联系人返回 404，内部错误返回 500，SSE 开流后轮询失败会发送 `event: error` 并断开。

## 语音

共用 `--chat <会话>` [`--server-id` 或 `--local-id`] [时间范围] [`--decoder-cmd` 本地命令]。`wxkit voice status --json` 只读查看语音条数与解码器。批量结果含 `total, succeeded, failed, skipped, items, skipped_databases`，逐项核对 `status` 和失败摘要。指定单个 ID 时返回数组，跳过不可读库时返回 `{voices, skipped_databases}`。条目含 `server_id, local_id, create_time, chat_username, format, bytes`。

| 命令 | 专属参数 | 结果 |
| --- | --- | --- |
| `wxkit voice export` | `--out <目录>` [`--limit`=50] [`--decode-wav`] [`--overwrite`] | `path` 为导出文件。微信 SILK 默认导出 `.silk`，其他格式按检测结果保存。 |
| `wxkit voice transcribe` | [`--limit`=20] [`--backend` auto/whisper-cli/sherpa-onnx/custom，默认 auto] [`--model` 路径] [`--asr-cmd` 命令] [`--language`=zh] [`--no-cache`] [`--keep-wav` 目录] | 返回 `backend, cached, text`，保留 WAV 时增加 `path`，会覆盖同名 WAV。 |

微信 SILK 转 WAV 或转写需另装 `silk_v3_decoder`，也可用 `--decoder-cmd '程序 {input} {output}'` 输出 WAV。转写另需本机 Whisper 或 sherpa-onnx 后端及 `--model`。自定义后端需 `--asr-cmd`，可用 `{input} {output} {model} {language}`。

## 文章、视频号与直播分享

先用 `wxkit spread --help` 或 MCP 的 `tools/list` 确认本机支持。两个命令均可指定时间范围，时间仅筛选聊天分享。统计覆盖账号下所有可读会话，不支持限定某个群。

| 命令 | 参数 | 结果 |
| --- | --- | --- |
| `wxkit spread top` / `spread_top` | `--kind` 可选 all、article、video_channel、live。默认至少一个群，`--min-groups 0` 包含仅在私聊分享的内容。`--keyword` 匹配标题、描述或作者，`--limit` 默认 20 | `items` 按覆盖群数优先排序。核对 `total_matched` 和 `truncated`。命中任一卡片后，同一内容在时间窗内的其他分享也计入 |
| `wxkit spread show` / `spread_show` | `--content-id`、公众号文章 `--url`、作品 `--feed-id`、直播 `--live-id` 四选一 | 从顶层读取统计和 `chats`，按首次分享时间排列。优先复用 `content_id`，不要将朋友圈动态的 `feed_id` 当成视频号作品 ID |

只对照相同的 `content_id`。聊天取 `meta.content_id`，推送、收藏和朋友圈取顶层条目字段。群数门槛只筛选内容，`message_count` 和 `chats` 包含私聊。引用与合并转发内的卡片不单独计数。

核对 `coverage`、`skipped_shards` 和 `warnings`。推送 `in_articles`、收藏 `is_favorited`、朋友圈 `sns_post_count` 使用全部本机缓存。未核对的来源标为 `checked=false`。直播收藏状态未知。`null` 不可转成零或否，朋友圈有解析错误时仅报告已确认的数量。

## 微信收藏夹

| 命令 | 专属参数 | 成功输出（`--json`） |
| --- | --- | --- |
| `wxkit favorites list` | [`--kind` 类型=all] [时间范围] [`--raw`] [`--limit`=30] [`--offset`=0] | 收藏条目数组。 |
| `wxkit favorites search` | `<关键词>` [`--kind` 类型] [时间范围] [`--offset`=0] [`--limit` 条数=30] [`--raw`] | 收藏条目数组；关键词为位置参数。时间、来源和类型可在返回后核对。 |
| `wxkit favorites export` | `--format <md/jsonl> --out <文件>` [`--kind` 类型=all] [时间范围] [`--raw`] [`--limit`] | 单元素数组，含 `out, count`。 |

收藏类型为 all、text、image、voice、video、link、article、file、location、playlist、video_channel、other。
条目列含 `local_id, fav_type, type_code, update_time, from_username, from_name, chat_name, title, summary, url, source_name, tags`；`--raw` 可带 `raw_xml`。

## 公众号推送与正文归档

`mp` 是 `articles` 的别名。推送时间筛选支持 `--tz`。推送命令读取本机微信数据库。独立归档命令可以直接使用用户已选定的公开链接或已保存网页。

| 命令 | 常用参数 | 用途 |
| --- | --- | --- |
| `wxkit articles status` | 无 | 检查推送分片可读状态和覆盖范围。 |
| `wxkit articles accounts` / `wxkit articles list` | [`--account` 公众号] [`--keyword` 关键词] [`--since` 起点] [`--until` 终点] [`--limit` 条数] [`--offset` 偏移] | 汇总公众号或列出收到的推送。 |
| `wxkit articles export` | 同 `list`，另加 `--format <md 或 jsonl> --out <文件>` | 默认全量，显式 `--limit` 才截断。核对 `total_matched, exported, truncated, has_more`。 |
| `wxkit articles new` | [`--limit` 条数] [`--peek`] | 查看本机新增推送。`--peek` 保留上次读取位置。 |
| `wxkit articles fetch` | `--url <链接>` 可重复，或 `--urls-file <清单>`。可加 `--no-images` | 联网读取用户选定的公开正文，保存元数据和可用图片。 |
| `wxkit articles import-html` | `--file <HTML 文件> --url <原文链接>` | 离线导入普通浏览器另存的网页和旁边同名的 `_files` 文件夹。 |
| `wxkit articles search` | `<关键词>` [`--limit` 条数] | 离线搜索已归档正文和标题。 |
| `wxkit articles export-archive` | `--id <归档 ID>` 可重复，另加 `--out <目录>` | 导出正文和已归档的本地媒体。 |
| `wxkit articles usage` | 无 | 查看归档正文、媒体和元数据占用。 |

`fetch` 和 `import-html` 均支持 `--max-html-mib`（默认 8，范围 1 至 32）、`--max-images`（默认 48，范围 1 至 256）、`--max-image-mib`（默认 5，范围 1 至 20）和 `--max-total-image-mib`（默认 24，范围 1 至 96）。抓取或导入后核对正文与媒体覆盖。遇到访问验证时，可用普通浏览器另存已打开的正文并离线导入。导入保留本地可用的 JPEG、PNG、GIF、WebP，远程图片可能缺失。新版创建的部分归档保存补图信息。对同一原文 URL 重新运行 `fetch` 时可直接请求缺失图片，沿用已归档正文。旧归档缺少补图信息时可能重新获取原正文。

## 收藏表情

`wxkit emoji extract --md5 "<MD5,MD5>" --out-dir "./表情" --json` 从本账号缓存提取。每个 MD5 为 32 位十六进制，可逗号分隔或重复传入 `--md5`。输出目录须在微信数据目录外。`--max-bytes` 默认 5242880（5 MiB）。

年报默认对 `top_sent_stickers` 前五项运行 `wxkit emoji extract --md5 "<MD5,MD5,...>" --out-dir "<临时目录>" --max-bytes 3145728 --download --json`。只有明确要求纯离线生成时才去掉 `--download`。先查本机原图，再按普通表情表、商店表和消息元数据里的地址从微信官方图床取原图，尽量保留动图。断网、原图失效或超过 3 MiB 时先用本机缩略图，仍无可用图片再试官方缩略图。聊天记录只在本机分析，绝不上传。

回执含 `total_requested, extracted, missing, items`。逐项核对 `md5, status, source, path, mime, bytes, error`，只读取成功写入指定目录的文件。成功项的 `quality` 为 `original`（原图）或 `thumbnail`（缩略图）。

| 命令 | 专属参数 | 成功输出（`--json`） |
| --- | --- | --- |
| `wxkit emoji urls` | [`--out` 文件] [`--print`] | 不指定输出时返回 URL 数组，每项含 `url`。指定 `--out` 返回 `out, total_urls, sample_urls`，样例最多 10 条。文件每行一个地址。 |
| `wxkit emoji export` | [`--urls-file` 清单] [`--out-dir` 目录] [`--group-size` 张数=50] [`--flat`] [`--concurrency` 并发数=6] [`--skip-existing`] [`--http-timeout` 秒=30] | 单元素数组，含 `out_dir, downloaded, skipped, failed`；有下载失败时随后以失败退出。 |

只保存清单时用 `wxkit emoji urls --out "./emoji-urls.txt"`。在非 JSON 模式下，未指定文件或使用 `--print` 会逐行打印 URL；仅指定文件会打印路径和条数。
下载默认从表情库读取 URL，输出到当前用户的 `Downloads/wxkit_emoji_<时间戳>`。`--flat` 优先于分组大小。复用相同清单、输出目录和分组参数，加 `--skip-existing` 续传；提供 `--urls-file` 的下载无需账号或密钥。

## 磁盘盘点与清理（storage / clean）

日期筛选支持 `--tz`。清理 `--before` 严格排除边界，日期按当天零点解析。`storage plan` 与清理预览复用资格检查，`orphan_hd_count` 统计无法确认普通原件的高清图，默认保护。预览 `--details-limit` 默认 200，检查 `total_details, returned_details, details_truncated`。

确认范围、还原文件和常见错误见[磁盘盘点与清理工作流](workflows/storage-cleanup.md)。`storage` 全程只读；`clean` 把文件移入隔离区，**唯一物理删除入口是 `clean gc --force`**。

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
| `wxkit clean apply` | `--plan <名>` [`--details`] [`--execute` [`--yes`]] [`--hash`] [`--quarantine-dir`] | `--yes` 必须配合 `--execute`。复核保存的清单：指纹不符/缺失/漂移的条目剔除（`plan-changed` 等）。未执行时为 `apply-preview`，执行时无可移动条目为 `apply-noop`，实际执行返回 run 回执 + `plan` + `preflight_skipped_by_reason`。 |
| `wxkit clean resume` | `--batch <id>` [`--yes`] [`--quarantine-dir`] | 续跑 `running` 状态批次；回执同 run，`resumed:true`。 |
| `wxkit clean run` | 同 plan 的筛选与显示选项，不支持保存计划+ [`--execute`] [`--yes`] [`--hash`] [`--quarantine-dir`] | 未 `--execute`：同 plan 且 `mode:"dry-run"`；执行后单对象 `batch, moved, moved_bytes, isolated_bytes, released_bytes, resumed, reclaimable_bytes, skipped[], dirs_removed, quarantined_at, status:"done"`。 |
| `wxkit clean list` | [`--quarantine-dir`] | 批次数组：`batch, status, created_at, planned, planned_bytes, moved, moved_bytes`。 |
| `wxkit clean verify` | `--batch <id>` [`--full`] [`--quarantine-dir`] | 单对象：`entries, at_quarantine, bytes_in_quarantine, at_origin, missing, duplicated, size_mismatch, hash_mismatch`。 |
| `wxkit clean restore` | `--batch <id>` [`--path` 前缀] [`--quarantine-dir`] | 单对象：`status:"restored"/"restore-partial"/"restore-empty", restored, restored_bytes, noop_pending, conflicts, missing`。 |
| `wxkit clean gc` | `--older-than` 时长=30d 或 `--batch <id>`（可重复，二选一） [`--force`] [`--quarantine-dir`] | 未 `--force`：`candidates, batches[], isolated_bytes, force_required:true, released_bytes:0`；`--force`：`removed, count, failed[], batches[], isolated_bytes, released_bytes, volume_available_before/after_bytes`（释放量为卷净增量）。 |
| `wxkit clean export-files` | [`--chat`] [`--since`] [`--until`] [`--min-size`] [`--ext`] `--out <目录>` [`--limit`=10000] [`--preview`] | 单对象，含 `attribution, entries, entries_truncated, planned, planned_bytes, copied, copied_bytes, copy_failed, skipped`。按会话批量复制只采纳 `verified_path`。预览只列出范围与归属证据。 |

关键行为：

- 窗口类组（img-orig/rec/video/migrate/business）需要 `--chat`/`--chat-kind` 或 `--before`，否则报错；`--protect` 不视为范围限定。
- `clean plan` 仅预览或保存，已移除 `--execute`、`--yes`、`--hash` 和 `--quarantine-dir`。`run` 和 `apply` 默认预览。
- 执行前须完全退出微信，执行期间账号加锁。非交互执行必须用 `--yes`，交互执行超过 20 GiB 或 20 万个文件需二次确认。
- Windows 上 `storage` 不按硬链接去重，`shared-hardlink` 守卫暂不生效。隔离移动不立即释放磁盘空间。
- 跳过原因：`recent-24h`、`shared-hardlink`、`shared-content`、`protected-chat`、`conflicting-chat`（目录归属与资源归因冲突）、`unassigned-chat`、`other-chat`、`no-local-original` / `replacement-also-selected` / `unrecognized-thumbnail`（缩略图无本地替代）、`vanished`、`cloud-placeholder`、`changed-since-plan`、`plan-changed`、`plan-missing-or-invalid`、`plan-no-longer-eligible`、`unsafe-source`、`unsafe-quarantine-path`、`quarantine-conflict`、`hash-failed`、`replacement-vanished`。`--include-shared` 解锁共享类，`--allow-unverified-thumbs` 解锁缩略图替代校验。
- 缩略图/视频封面默认要求本地存在原件或高清替代（同目录同资源名、非空、且不在本批被清理）。
- `--scope media` 覆盖 `message_resource.db`、`media_<N>.db`、`hardlink.db`、`message_fts.db`。资源库可读时，`storage` 和 `clean` 自动启用视频与聊天文件的会话归因。
- 图片按 `md5(用户名)` 目录与资源库 md5 双路归因；未命中资源走时间/大小路径。清理批次格式为 v2（清单含文件身份指纹），v1 批次仍可 verify/restore。

## 离线复用和故障恢复

| 现象 | 恢复或交付 |
| --- | --- |
| 未找到包含 db_storage 的账号 / 指定账号不存在 | 检查 `--wechat-data-dir` 指向账号目录的上级，重新列账号，用返回的目录名选择。 |
| 有多个账号，请使用 --wxid 指定账号 | 请用户选定一个账号，给后续每个读库命令带同一账号参数。 |
| missing / stale 或部分目标缺少可验证的密钥 | 先查 `wxkit status --json`，仅 `partial_missing_keys` 用 `keys sync --scope <范围> --reuse-local --json`，再复查同一账号和范围的状态。`pending` 非零时按可读范围交付。 |
| 同步超时 | 查看 `timed_out` 和 `pending`。已验证记录会保存。 |
| 通讯录不可读 / 未找到群聊 | 检查 chat 范围与群标识；只能读会话时用精确标识，说明名称或标签缺失。 |
| 未找到该群的公告记录 | 核对群标识，说明当前本地库未找到公告。 |
| 消息返回 skipped_shards | 记录跳过的分片，核对所需范围的密钥状态。仍有缺口时按部分覆盖交付。 |
| 导出路径位于数据目录内 | 选择解析后位于源目录外的文件或目录，再运行导出。 |
| 部分表情导出失败 | 按回执报告成功、跳过、失败数，用同一清单和目录续传。 |
