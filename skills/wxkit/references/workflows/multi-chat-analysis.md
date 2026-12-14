# 多群分析与关键词追踪

先查 `wxkit status --json`，按 [预检](../../SKILL.md#预检) 处理密钥状态。多账号固定 `--wxid`，MCP 传 `wxid`。关键词搜索可复用 FTS 索引。`--content-only` 只匹配正文，`--expand-forwarded` 展开转发。出现 `truncated_by_bytes` 时缩小窗口重查，保持筛选条件一致后再使用下一页游标。

先确定群和时间窗口。用 `contacts search` 核对每个群的 `username`，按用户时区构造同一组带偏移的 RFC3339 起止时间。按主题搜索时固定关键词，了解整段讨论时分别用 `messages list` 读取各群的同一窗口。

```sh
wxkit messages search "<关键词>" --chat "<群一 username>" --chat "<群二 username>" --since "<起点>" --until "<终点>" --limit 100 --json
```

只知道要找文件时，用 `--type file` 并省略关键词。搜索下一页时保留所有筛选，用 `--cursor "<next_cursor>"` 原样传回上一页的游标，直到未返回游标或达到用户给定的范围。逐页记录 `skipped_shards`，合并时保留群标识，同一非零 `server_id` 在同一群只引用一次。有跳过分片或提前停止时说明覆盖缺口。

核对指定发言人的承诺时，加 `--sender "<联系人或微信 ID>"`，自己的发言用 `--sender @me`。用户指定整天时可以把起止日期设为同一天，并传入适用的时区偏移，如 `--tz +08:00`。跨夏令时边界时使用各端点各自的 RFC3339 偏移。

命中消息缺少上下文时，用结果中的 `chat_username` 和 `server_id` 定位前后文。结果只有 `Msg_<32 位十六进制哈希>` 时，也可用这个原样标识重开会话。优先使用正整数 `server_id`，没有可用服务器 ID 时用 `--local-id` 传入消息的 `local_id`。两种 ID 按原始十进制文本保留，避免在浮点数解析中丢失精度。

```sh
wxkit messages context --chat "<username>" --server-id "<server_id>" --before 5 --after 5 --json
wxkit messages attachments --chat "<username>" --server-id "<server_id>" --json
```

将同一议题的各群讨论并列核对，写清已经决定的事项、仍有分歧的问题和下一步。承诺记录只认消息里明确表达的负责人、行动和期限。未说明的字段留空或标为待定。补充文件时依据附件定位结果说明本地是否可用，需要复制时进入[聊天文件归档](storage-cleanup.md#聊天文件归档)。

每项关键结论附一到两条来源，例如 `群名 · 发言人 · 2026-12-08 15:30 +08:00 · server_id 123456789`。只有 `local_id` 时保留群标识，并将来源明确标为 `local_id`。需要区分主张时在来源旁附必要的短引语。结尾列出实际群列表、时间范围和跳过分片数。
