# 微信磁盘盘点与清理

用户的痛点：微信动辄占用几十上百 GB，"不知道清什么、不敢清、客户端清理不彻底"。
本工作流 = 只读盘点 → 分档建议 → 显式确认 → 隔离式清理（可还原）→ 对账复核。
wxkit 的清理**只移动到隔离区**，唯一的物理删除入口是 `clean gc --force`。

## 硬性纪律（违反即停）

1. **先盘点后行动**：任何 `clean run` 之前必须先 `storage summary/plan` 并把数字亮给用户。
2. **plan 即合同**：把预览 JSON 存档；`--execute` 只能基于用户确认过的选择器；改选择器须重新预览确认。
3. **未经用户明确确认不得 `--execute`**；无人值守只允许建议集（thumb/img-hd/cache/temp），且单批 ≤20GB。
4. **微信必须完全退出**才能 `--execute`；检测到进程运行时命令会直接拒绝。
5. 永不建议触碰 `db_storage/**`、`Backup/`、配置与密钥；聊天文件（`chat_file`）只能 `export-files` 归档，不能删。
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

## 排障

| 现象 | 处置 |
| --- | --- |
| `检测到微信正在运行` | 引导用户完全退出微信（含后台进程）后重试。 |
| `--quarantine-dir 必须与…同一磁盘卷` | 隔离区须与微信数据同卷；换同卷路径。 |
| `候选为空` | 检查 `--kind`/`--chat`/`--before` 组合与 `recent-24h`/`shared-hardlink` 跳过原因。 |
| 清完 Finder 数字没变 | 用 `clean verify` 对账 + 解释硬链接/clonefile/回填三类原因。 |
| 消息分片 `unavailable_shards` | 引导 `wxkit keys sync --scope chat`（需退出微信）后重跑 chats。 |
