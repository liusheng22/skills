# 微信磁盘盘点与清理

先查 `wxkit status --json`，按 [预检](../../SKILL.md#预检) 处理密钥状态。多账号固定 `--wxid`，MCP 传 `wxid`。盘点 `storage plan` 使用清理预览的资格检查。保护无法确认普通原件的高清图，核对 `orphan_hd_count`。明细默认 200 条，`details_truncated` 为真时按需调高 `--details-limit`，汇总按全部候选计算。

用户的痛点：微信动辄占用几十上百 GB，"不知道清什么、不敢清、客户端清理不彻底"。
本工作流 = 只读盘点 → 分档建议 → 显式确认 → 隔离式清理（可还原）→ 对账复核。
`clean run` 和 `clean apply` 执行时将文件移入同卷隔离区，**不会立即释放物理磁盘空间**。只有 `clean gc --force` 物理删除后才可能腾出空间，删除后无法回滚。

## 硬性纪律（违反即停）

1. **先盘点后行动**：执行 `clean run` 或 `clean apply` 之前必须先 `storage summary/plan` 并把数字亮给用户。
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

无密钥时仅给 `storage summary` 和 `storage chats` 加 `--media-only`（attach 目录以 md5 展示，会话归因受限）。`storage plan` 不支持此参数。
向用户解释口径：`logical` 为文件字节数；`allocated` 为按 4KiB 块取整的对账口径；
缩略图类标注"可再生（可能随浏览回填）"。

## 第二步 · 分档建议

| 档位 | 内容 | 风险 |
| --- | --- | --- |
| 建议集 | thumb（三类缩略图）、cache、temp | 缩略图可能随浏览回填 |
| 建议集中的高清副本 | img-hd | 可能是仅存的高清版本。逐项确认对应原件存在、可打开、清晰度满足需要且不会一并清理，否则保留 |
| 需窗口 | img-orig（图片原件）、rec（转发媒体）、video（视频）、migrate、business | 中：不可再生，须 `--chat`、`--chat-kind` 或 `--before` |
| 永不清 | 聊天文件、rec_file、db_storage、Backup、未知内容 | —（export-files 可归档聊天文件） |

选择器示例：

```sh
wxkit clean plan --kind thumb --save images --json           # 仅预览并保存缩略图计划
wxkit clean plan --kind img-orig --chat "<username>" --json  # 单会话原件
wxkit clean plan --kind video --before 2025-01-01 --details --json  # 修改时间严格早于本机时区 2025-01-01 零点
```

`--before` 按文件修改时间严格排除截止秒。只填日期即当天零点，默认本机当前偏移，可用 `--tz +08:00` 固定。若要包含某日，请传次日日期。

窗口类不给 `--chat`、`--chat-kind` 或 `--before` 会直接报错，这是防"一键全删"的闸门。
默认保护 24 小时内修改的文件（`recent-24h`）。macOS 和 Linux 默认跳过共享硬链接（`shared-hardlink`）。Windows 的 `storage` 暂不按硬链接去重，清理时该守卫不生效，身份复核也缺少可靠的文件编号和链接数。不要把预计可回收量当作实际释放量。

## 第三步 · 执行与复核

```sh
wxkit clean apply --plan images --details --json  # 复核上一步保存的清单
# 用户明确确认复核结果并完全退出微信后，才执行同一计划
wxkit clean apply --plan images --execute --yes --json
wxkit clean verify --batch "<id>" --json          # 对账：条目应在隔离区
wxkit storage summary --json                    # 对比微信目录占用变化
```

`clean apply` 的 `--yes` 必须配合 `--execute`，非交互模式用它确认执行。交互模式超过 20 GiB 或 20 万个文件时仍需二次确认。核对 `moved`、`moved_bytes`、`reclaimable_bytes` 与 `skipped`。同卷隔离的 `released_bytes` 为 0。

## 第四步 · 回滚与收尾

```sh
wxkit clean list --json
wxkit clean restore --batch "<id>" --json         # 移回原位，绝不覆盖
wxkit clean gc --older-than 30d --json          # 仅预览过期批次
```

- 确认不再恢复且用户明确授权物理删除后，按批次分别运行 `wxkit clean gc --batch "<id>" --force --json`，检查 `failed` 和 `released_bytes`。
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

图片需要解密时，在同一条命令中指定新图片路径并加 `--decrypt`，核对 `export.image_type`。V2 默认尝试本机 `kvcomm`。数据库内的语音用 `wxkit voice export --chat "<chat_username>" --server-id "<server_id>" --out "./语音" --json`。

报告 `export.path`、`export.bytes` 和附件归属依据。遇到 `skipped_shards` 或 `attachment.skipped_databases` 时注明覆盖缺口。

## 排障

| 现象 | 处置 |
| --- | --- |
| `检测到微信正在运行` | 引导用户完全退出微信（含后台进程）后重试。 |
| `--quarantine-dir 必须与…同一磁盘卷` | 隔离区须与微信数据同卷；换同卷路径。 |
| `候选为空` | 检查 `--kind`/`--chat`/`--before` 组合与 `recent-24h`/`shared-hardlink` 跳过原因。 |
| 清完 Finder 数字没变 | 先用 `clean verify` 对账。同卷隔离不释放空间，回收后再核对卷可用空间变化、硬链接和缓存回填。 |
| 消息分片 `unavailable_shards` | 仅 `partial_missing_keys` 时用 `wxkit keys sync --scope chat --reuse-local --json` 后重跑。其他状态按预检分支处理。仍有缺口时报告归因覆盖范围。 |
