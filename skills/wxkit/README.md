# wxkit

微信 4.x 本地数据查询与导出技能，适用于 macOS、Windows 和 Linux。命令与 [wxkit v0.9.0 CLI](https://github.com/liusheng22/wxkit) 对齐。
A local WeChat 4.x skill for macOS, Windows and Linux, based on wxkit v0.9.0.

安装后，打开[场景提示词手册](https://github.com/liusheng22/wxkit/blob/main/docs/prompts.md)，按场景复制中文提示词给 AI Agent。

## 能力矩阵 / Capabilities

| 能力 / Area | 可执行的操作 / Operations |
| --- | --- |
| 账号与密钥 / Accounts and keys | 发现账号、分类计数、按库或范围校验、增量同步或本机 TSV 导入 / Discover accounts, count databases, verify, sync or import keys by scope or database. |
| 数据库 / Databases | 列库及 WAL 状态、查看表结构、导出含已提交 WAL 的明文快照 / Inspect databases, WAL metadata and schemas, or export a plaintext snapshot including committed WAL changes. |
| 通讯录 / Contacts | 搜人或群、按类型或标签筛选、列好友标签、群成员与群公告 / Resolve people and groups, filter by kind or label, list labels, members and announcements. |
| 会话与动态 / Sessions and feeds | 最近会话、未读计数与消息、跨会话新消息，可包含隐藏会话 / List recent sessions, unread counts and previews, or new messages across chats, optionally including hidden sessions. |
| 聊天记录 / History | `messages` 跨群检索、上下文、`revoked` 撤回审计、`attachments --decrypt` 解密附件。`export --format html --with-media` 导出含图聊天，md/jsonl/txt 支持 `--incremental --append`。 |
| 图片 / Images | `media decrypt` 离线解密单图或目录。V2 默认尝试本机 kvcomm。`media key` 支持 derive、set、status、clear。 |
| 朋友圈 / Moments | `sns list`、`sns search`、`sns notifications` 查询本机缓存。`sns media` 下载图片和 MP4，`sns export --format html --media` 导出画廊，也可选 md 或 jsonl。 |
| 统计与汇总 / Reports | `stats` 排行与小时分布，`report` 以终端摘要或纯 JSON 输出客观统计。用[离线模板](assets/templates/)生成年度或单会话 HTML 报告。用户需要话题或口头禅总结时，由 Agent 另行抽样分析消息。`extras money`、`extras files`、`extras mini` 汇总转账红包、文件和小程序。 |
| 关系分析 / Relationships | `relations awaiting`、`relations bonds` 提供末条消息和互动变化，承诺与履约由 Agent 核对上下文。 |
| 索引与监听 / Index and events | `index status`、`index build`、`index clear` 管理账号索引。`watch` 监听新消息，`serve` 提供本地 HTTP 和 SSE，`mcp` 提供 38 个工具。 |
| 语音 / Voice | `voice export` 导出微信 .silk，转 WAV 需另装 silk_v3_decoder 等解码器，`voice transcribe` 还需本地识别后端。 |
| 微信收藏夹 / Favorites | 按类型或时间浏览、关键词搜索、导出 Markdown 或 JSONL / Browse by type or date, search by keyword, export Markdown or JSONL. |
| 自定义表情 / Emoji | `wxkit emoji extract --md5 "<MD5,MD5>" --out-dir "./表情" --json` 默认查本机缓存。另支持提取 URL、分组下载和续传。 |
| 综合分析 / Workflows | 每日简报、待回复与承诺追踪、联系人复盘、微信群精简防折叠摘要 / Daily briefing, reply and commitment tracking, contact review, compact group digest for reposting. |

## 五套年度报告模板

按[年度报告工作流](references/workflows/annual-report.md)运行 `wxkit report`，设置 `WXKIT_TEMPLATE` 选择[模板](assets/templates/)。默认用 `risograph-zine` 复古纪念票。另有 `editorial-gallery` 美术馆画册、`dreamy-story` 八幕情绪卡、`bold-wrapped` 波普杂志、`telemetry-dark` 暗夜仪表。单会话和区间报告选仪表。

仅在用户要求年度词云、高频词或口头禅时，按 [annual-report 工作流](references/workflows/annual-report.md) 抽样，将词条写入 `word_cloud`，抽样说明写入 `word_cloud_scope`。五套模板开启脱敏后均遮蔽词云。

五套均可离线打开、切换脱敏、保存带同款二维码的 PNG 和复制 AI 复刻口令。分享前检查预览，原 HTML 保留嵌入的统计和图片。

年报默认取 `top_sent_stickers` 前五项，运行 `wxkit emoji extract --md5 "<MD5,MD5,...>" --out-dir "<临时目录>" --max-bytes 3145728 --download --json`。本机没有可用原图时，从微信官方图床补图，尽量保留动图。断网或原图超过 3 MiB 时自动用本机缩略图。没有图片也会保留排名和次数。聊天记录只在本机分析，绝不上传。明确要求纯离线生成时去掉 `--download`。

## 三层按需读取 / Progressive disclosure

1. [技能入口 / Router](SKILL.md) 首先加载，完成安全预检并选择命令或工作流。Start here for safety checks and routing.
2. [命令参考 / CLI reference](references/cli-reference.md) 按需查参数、JSON 和三端排障。Consult for flags, output contracts and troubleshooting.
3. 每次只读匹配的一份流程。Open only the matching workflow. [年度报告 / Annual report](references/workflows/annual-report.md) · [简报 / Briefing](references/workflows/daily-briefing.md) · [待办 / Actions](references/workflows/action-tracker.md) · [联系人 / Dossier](references/workflows/contact-dossier.md) · [群摘要 / Group digest](references/workflows/group-summary.md)

## 安装 / Installation

先安装 CLI，再安装技能。推荐搭配 `wxkit mcp` 做免 shell 只读快查，Skill 负责编排 CLI 和生成报告。Install the CLI first, then add the skill.

**macOS / Linux**

```sh
curl -fsSL https://raw.githubusercontent.com/liusheng22/wxkit/main/scripts/install-wxkit.sh | bash
```

**Windows（cmd）**

```cmd
curl -fsSL https://raw.githubusercontent.com/liusheng22/wxkit/main/scripts/install-wxkit.cmd -o "%TEMP%\install-wxkit.cmd" && "%TEMP%\install-wxkit.cmd"
```

**验证 CLI 并安装技能 / Verify the CLI and install the skill**

```sh
wxkit --version
npx skills add liusheng22/skills --skill wxkit
```

微信源库只读，不发微信消息。导出到 `xwechat_files` 外，不打印、复制或上传明文密钥。撤回审计复用已有索引，无索引时直扫，无法恢复原文。

先运行 `wxkit status --json`，核对 `key_state`、`coverage` 和 `databases`。多账号时用 `wxkit accounts --json` 选择账号，随后带 `--wxid "<账号目录名>"` 重查。MCP 先用 `status`，除 `accounts` 外都可以传 `wxid` 覆盖默认账号。

- `ready` 表示所选库已就绪，继续查询。
- `partial_missing_keys` 表示还有有效密钥可复用。用 `wxkit keys sync --scope <范围> --reuse-local --json` 离线校验一次，复查仍有缺口时说明可读范围。
- `first_time_no_keys` 表示首次未初始化。经授权后在支持的平台运行 `wxkit keys sync`，或从已授权的本地文件用 `wxkit keys sync --from <文件.tsv>` 导入。
- `all_keys_expired` 表示已有密钥全部失效，按首次初始化流程重新获取或导入有效记录。首次和全部过期均跳过本地复用。同步后重新检查状态。

## 查询约定

无偏移日期默认本机时区，指定 `--tz` 覆盖。清理 `--before` 排除截止时刻。新消息总量读 `total_messages_matched`，会话分页使用 `--offset`。消息搜索支持 FTS、`--content-only`、`--expand-forwarded`。朋友圈查询检查 `cache_status`。桌面微信只缓存浏览过的动态，查不到时请用户先在电脑微信打开朋友圈刷新。真实媒体用 `wxkit sns media --feed-id "<ID>" --out "./媒体"` 或 `wxkit sns export --format html --media --out "./朋友圈.html"`，自动访问微信 CDN 并用 ISAAC-64 解密。交付画廊时保留同名 `_media` 目录。
表情下载、公众号抓取和朋友圈媒体下载会联网。显式启用 `watch --webhook` 会向指定地址发送消息内容。参数、回执和限制见完整[命令参考](references/cli-reference.md)。

## MCP 工具清单

`accounts`、`clean_plan`、`contacts_announcements`、`contacts_detail`、`contacts_labels`、`contacts_list`、`contacts_members`、`contacts_search`、`extras_files`、`extras_mini`、`extras_money`、`favorites_list`、`favorites_search`、`index_status`、`messages_attachments`、`messages_context`、`messages_export`、`messages_list`、`messages_revoked`、`messages_search`、`mp_list`、`mp_search`、`new_messages`、`relations_awaiting`、`relations_bonds`、`sessions_list`、`sns_list`、`sns_notifications`、`sns_search`、`stats`、`stats_report`、`status`、`storage_chats`、`storage_diff`、`storage_files`、`storage_summary`、`unread`、`voice_status`。
