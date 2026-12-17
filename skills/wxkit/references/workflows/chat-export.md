# 聊天导出、核验和离线阅读

先按 SKILL.md 做预检。用精确账号和会话 ID，每个会话单独归档。脚本使用 Python 3.9 以上标准库，`S` 指当前技能目录下的 `scripts`。所有输出、临时文件和 shell 重定向都放在微信数据目录外的私有新目录。不要把整份 JSONL 送入模型。

## 导出

先用 `wxkit messages export --help` 核对当前版本支持的选项。下例将回执写入单独文件，`--progress` 的进度只显示在标准错误中。接续时换用新回执文件名，保留之前的回执。

```sh
S="/path/to/wxkit/scripts"  # 换成配套 Skill 的脚本目录
wxkit messages status --chat "<username>" --json
wxkit messages export --chat "<username>" --format jsonl --with-media --incremental --append --out chat.jsonl --json > receipt-001.json
python3 "$S/verify-export.py" chat.jsonl --receipt receipt-001.json --manifest manifest-001.json
```

- 用户只需文本时省略 `--with-media`。按需固定 `--since`、`--until` 和 `--tz`。每个账号、会话、时间段使用独立文件。大账号可分月导出，避免一次装入所有消息。跨月按相同时区、互不重叠的日期范围划分。
- 每次使用同一账号、会话、时间范围、时区、格式和媒体选项。设置了 `--limit` 且 `truncated=true` 时继续追加，最后按 `exported_total` 核对累计条数。不要拿普通导出的文件直接开始增量。
- 大会话可从首次导出起在上面的追加命令中加 `--resume --progress`。每 8,192 条保存一次。中断后按原参数重跑，先确认目标文件未被手工修改。不要用 `--reset-checkpoint` 恢复中断。
- 若首次就用 `--with-media` 追加 JSONL，补找旧记录中缺失的本地媒体时在原命令上加 `--retry-media`。分别核对 `media_retried`、`media_recovered`、`media_still_missing`。`media_missing` 只统计新增记录。补回媒体会更新旧行，重新核验回执并生成新清单。
- 追加会补入后来出现的低编号记录，不同步源库对旧消息的编辑或删除。需要反映此类变化、重建旧文本检查点或旧版不支持媒体重试时，使用新路径重新导出。
- 核验脚本支持对象或单元素数组回执。核对 `receipt_count_matches` 和 `receipt_file_matches`。新版按整个文件的 `file_sha256` 校验，旧回执只能核对路径，路径也缺失时文件匹配为 `null`。首次建立清单后，用 `python3 "$S/verify-export.py" chat.jsonl --check manifest-001.json` 复核。缺文件、哈希变化、回执不符、明确截断或跳过分片都会以非零状态退出。回执缺失时覆盖范围未知。单独检查媒体分类计数，清单无法证明手机历史齐全。

对于 CLI 用 SHA-256 命名的媒体，首次建清单也会核对文件内容与文件名。发现不一致时保留原件，改用新目录重新导出。

## 本地渲染

```sh
python3 "$S/render-chat.py" chat.jsonl --template bubble --out reading
python3 "$S/render-chat.py" chat.jsonl --template timeline --page-size 500 --out review
```

按需求选择一种即可。默认按时间重新排序，按月分卷，每页最多 500 条。用 `bubble` 阅读对话，用 `timeline` 对照发送时间。脚本在输出父目录临时建立 SQLite 排序库，预留磁盘空间。离线目录包含入口 `index.html`、分页文件与已复制的可用媒体，搜索仅作用于当前页。保留完整目录。重复生成换用新目录。

## 分享副本

```sh
python3 "$S/redact.py" chat.jsonl --out masked.jsonl
python3 "$S/render-chat.py" masked.jsonl --template bubble --out masked-pages
```

默认仅保留时间、本人标记和成员代号，正文替换为占位符，剔除原始 XML、身份字段、引用、卡片与媒体。确需保留文本时用 `--keep-text`，可重复指定 `--mask "项目代号"`。过滤只处理常见模式和已知名称，时间与语义仍可能识别个人。交付前人工复核，不要附带原始目录。未经明确授权不外发。

## 验收

核对导出路径、行数、跳过的消息库、媒体缺失和缩略图数量。核验脚本检查文件与回执是否相符。还需直接读取回执的 `decode_error_count` 和 `decode_error_total`，分别报告本次和累计的正文异常。缺失字段或 `null` 表示未知。即使 `messages_complete=true` 也不能省略这一步。打开首页和首尾分页检查时间与媒体，再告知用户文件位置、时间段和未覆盖项。
