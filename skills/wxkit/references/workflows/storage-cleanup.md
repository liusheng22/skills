# 微信磁盘盘点与清理

用户的痛点：微信动辄占用几十上百 GB，"不知道清什么、不敢清、客户端清理不彻底"。
本工作流 = 只读盘点 → 分档建议 → 显式确认 → 隔离式清理（可还原）→ 对账复核。
wxkit 的清理**只移动到隔离区**，唯一的物理删除入口是 `clean gc --force`。

## 硬性纪律（违反即停）

1. **先盘点后行动**：任何 `clean run` 之前必须先 `storage summary/plan` 并把数字亮给用户。
2. **plan 即合同**：把预览 JSON 存档；`--execute` 只能基于用户确认过的选择器；改选择器须重新预览确认。
3. **未经用户明确确认不得 `--execute`**；无人值守只允许建议集（thumb/img-hd/cache/temp），且单批 ≤20GB。
4. **微信必须完全退出**才能 `--execute`；检测到进程运行时命令会直接拒绝。
5. `db_storage/**`、`Backup/`、配置与密钥保持原位。聊天文件使用下方的归档流程复制。
6. 用户表达"不敢/不确定/先看看"时，只输出报告与建议，不执行任何清理。

## 第一步 · 盘点（只读）

```sh
wxkit storage summary --json          # 总量、分类、去重、对账口径
wxkit storage chats --top 20 --json   # 谁最占空间（媒体 + 消息库）
wxkit storage plan --json             # 分档建议与预计释放
```

无密钥也能跑：加 `--media-only`（attach 目录以 md5 展示，会话归因不可用）。
向用户解释口径：`logical` 为文件字节数；`allocated` 为按 4KiB 块取整的对账口径；
缩略图类标注"可再生（可能随浏览回填）"。

## 第二步 · 分档建议

| 档位 | 内容 | 风险 |
| --- | --- | --- |
| 建议集 | thumb（三类缩略图）、img-hd（高清副本）、cache、temp | 低：可再生或仅损失清晰度 |
| 需窗口 | img-orig（图片原件）、rec（转发媒体）、video（视频）、migrate、business | 中：不可再生，须 `--chat` 或 `--before` |
| 永不清 | 聊天文件、rec_file、db_storage、Backup、未知内容 | —（export-files 可归档聊天文件） |

选择器示例：

```sh
wxkit clean plan --json                                     # 建议集预览
wxkit clean plan --kind img-orig --chat "<username>" --json  # 单会话原件
wxkit clean plan --kind video --before 2025-01-01 --json     # 2025 年前的视频
```

窗口类不给 `--chat`/`--before` 会直接报错，这是防"一键全删"的闸门。
硬链接共享文件默认跳过（`shared-hardlink`）；24 小时内修改的文件默认保护（`recent-24h`）。

## 第三步 · 执行与复核

```sh
wxkit clean run --kind thumb,img-hd --execute --yes --json
wxkit clean verify --batch <id> --json          # 对账：条目应在隔离区
wxkit storage summary --json                    # 清理前后对比（释放量）
```

回执关键字段：`moved / moved_bytes / reclaimable_bytes / skipped`（跳过原因逐条列出）。

## 第四步 · 回滚与收尾

```sh
wxkit clean list --json
wxkit clean restore --batch <id> --json         # 移回原位，绝不覆盖
wxkit clean gc --older-than 30d --force --json  # 过期批次物理删除（须用户在场）
```

- 用户后悔：整批或 `--path` 前缀还原；目标已存在时记为 conflict 并跳过。
- 清理后微信表现：被清原件的气泡显示"已过期或被清理"，文字记录不受影响；缩略图可能随浏览回填。
- 多账号逐个 `--wxid` 执行；`all_users` 共享目录不在候选集。

## 聊天文件归档

批量归档群文件时，先用 `contacts search` 核对群的 `username`，再用同一会话和范围预览。`--since`、`--until` 筛选的是本地文件修改时间。需要按消息发送时间查找时，使用 `messages search` 的时间参数。

```sh
wxkit clean export-files --chat "<username>" --since "<起点>" --until "<终点>" --out "./群文件归档" --preview --json
```

在预览里核对 `attribution` 和 `entries`。`verified_path` 由会话目录确认归属，按群实际归档时只复制这类文件。`filename_index_candidate` 只靠文件名索引指向候选会话，`ambiguous` 表示有多个可能归属或文件重名，均留作逐条核对。`unknown` 表示缺少归属证据。用户要求批量复制时，确认预览范围后用同一筛选去掉 `--preview` 执行。对账 `copied`、`copied_bytes`、`copy_failed`、`skipped` 和 `entries_truncated`。

指定某个文件时，先在聊天消息中定位。已知名称可加关键词，只有文件类型也能查询。把命中的 `chat_username` 和 `server_id` 原样传给附件定位。消息没有可用的服务器 ID 时改用实际 `local_id`。

```sh
wxkit messages search --chat "<username>" --type file --json
wxkit messages attachments --chat "<chat_username>" --server-id "<server_id>" --json
```

核对消息、附件和证据。`candidate` 只匹配文件名和大小，结合发送时间、会话和文件内容确认具体文件。`ambiguous` 或 `unavailable` 时报告缺失证据。选定后，把本次 `attachment.files[].relative_path` 和位于微信数据目录外的新文件路径交给命令。复制会复核源文件，目标路径已有文件时返回错误。

```sh
wxkit messages attachments --chat "<chat_username>" --server-id "<server_id>" --file "<relative_path>" --out "./归档目标文件.pdf" --json
```

报告 `export.path`、`export.bytes` 和附件归属依据。遇到 `skipped_shards` 或 `attachment.skipped_databases` 时注明覆盖缺口。

## 排障

| 现象 | 处置 |
| --- | --- |
| `检测到微信正在运行` | 引导用户完全退出微信（含后台进程）后重试。 |
| `--quarantine-dir 必须与…同一磁盘卷` | 隔离区须与微信数据同卷；换同卷路径。 |
| `候选为空` | 检查 `--kind`/`--chat`/`--before` 组合与 `recent-24h`/`shared-hardlink` 跳过原因。 |
| 清完 Finder 数字没变 | 用 `clean verify` 对账 + 解释硬链接/clonefile/回填三类原因。 |
| 消息分片 `unavailable_shards` | 运行 `wxkit keys sync --scope chat --reuse-local --json` 后重跑。仍有缺口时报告归因覆盖范围。 |
