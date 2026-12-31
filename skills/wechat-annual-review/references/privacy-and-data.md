# 数据契约与发布检查

## 两次白名单投影

1. 提取器只读取指定夹具，或在真实请求获准后读取 `wxkit report --year YYYY --tz +08:00 --top 20 --json --no-interactive`。多账号明确传 `--wxid`，单群指定 `--chat`。任一分片错误或跳过分片、总量缺失、年份或时区冲突都会中止。年度窗口不保证本机缓存完整。
2. `project()` 按模式逐字段构造 `review.json`。网页、工程初建和工程改稿均经 `clean()` 再次投影，按相对路径、容器和真实帧数重新验证图片。原始会话名、成员名、账号、消息、错误明细、金额、标识映射和任意扩展对象**绝不进入 `review.json`**，也不提供给大模型。单群模式在不传 `--anonymous` 时，由本机脚本将清洗后的展示群名与 M01–M12 展示昵称单独写入同目录 `names.local.json`（不含 `wxid_`、`@chatroom` 或正文），仅由本机打包脚本直接读取以默认呈现真实群名和昵称；传入 `--anonymous` 可完全不生成或不载入该文件。
3. 仅接受非负整数计数。缺失不等于零。共同字段为 `mode`、`year`、`tz`、`total_messages`、`active_days`、`hourly`、`peak_day`、`peak_month` 和 `by_type`。日期限定当年有效的 YYYY-MM-DD，月份用 YYYY-MM。极值对象只含日期或月份及可空的 `count`。小时数组必须有 24 个计数。
4. 介质白名单仅含 `text, voice, image, video, emoji, file, link, quote, chat_history, video_channel, miniprogram, red_packet, transfer, revoke`。网页红包项默认关闭，只展示次数。语音统计没有单条录音或时长。

## 个人字段

- 总量保留 `sent, received, unknown_sender, sent_chars, received_chars, longest_streak_days, sent_sticker_total`。已知三项发件方总计时核对总量。拔河条的分母是已知收发之和。按每本约 2.5 万字估算书本数。
- `monthly` 每项只保留 `month, total, sent, received`。月份和收发量齐全才画双曲线。`daily` 只留 `date, total`。日合计与年总量一致才把缺失日当作零，否则标注无记录。保留 `peak_hour, quietest_day, late_night_sent_days, latest_sent_night`。「最少」只比较有消息的日期。夜间时间仅接受时分、时分秒或对象中的同格式 time，不转发周围文本。
- `workday_avg`、`weekend_avg` 分别用周一至周五和周末的消息合计除以当年对应日历天数，不调整节假日。必须提供周一开始的 7×24 `heatmap`，否则两项为空。`offline_days` 用当年 365 或 366 天扣除活跃天数，缺活跃天数时为空。
- `direct_self_reply_median_minutes` 为私聊本人的回复中位数，`other_reply_median_minutes` 为对方回复中位数。已知样本不足两次则省略。仅取 `reply_buckets.direct_self` 的 `under_1m, m1_to_5, m5_to_30, m30_to_4h`，同名加 `_pct` 为百分数。缺档、合计不足两次或与明确样本数不符时隐藏分布。
- `pins` 按 `top_chats` 的条数降序取最多五项，每项除以年度总量，`top5_share` 是这些比例之和。「常聊」按消息数排名，不读取置顶设置。`duality` 只从 `group_messages` 与 `direct_messages` 各自的 `received, sent` 或明确的 `group_received, direct_received, group_sent, direct_sent` 算出四个百分数。只接受显式 `bidirectional_count`。只有群私总量、排行榜或无分方向字段时，不猜测收发比例。
- 官方表情只接受固定标签词表和次数，个人 `top_emojis` 最多五个，展示前三。方括号表情与自定义表情消息是不同统计。默认不搜索。授权 `--count-words` 后仅对固定短句逐个执行本地 `messages search`，限定当年、时区、文字和本人，按游标查询。命中消息计一次，词之间可重叠。截断、游标异常或分片错误时舍弃该词。只留 `lexicon` 前五个词及条数。夹具模式仅读取合成 `hits`，无任何账号调用。

## 候选图片与分享

- 本人 `top_sent_stickers` 最多取 20 张，`--offline` 只用本地缓存。未提供该选项时会尝试官方图床，须事先获得认可。单张上限默认 1 MiB，可用 `--max-sticker-bytes` 调整至 16 MiB。图像以 `assets/stickers/NN.ext` 保存，数据只含 `src, count, frames`。检查 GIF 子块、PNG/APNG 块与 CRC、WebP RIFF 和 JPEG 标记。容器检查不能保证所有像素都能解码，也无法替代人工检查图像内容。
- HTML 内嵌候选池和脱敏数据，脚本与样式采用 SHA-256 CSP，外部连接禁用。工程以本地渲染器绘制海报，时间轴使用 HyperFrames 的 GSAP 引用。图片、音频或获准自填的文案可能含个人信息。隐藏控件只改变展示，分享前复核成品，避免分享整个工程或输入目录。

## 单群统计

基础输入来自 `wxkit report --chat <群> --year YYYY --tz +08:00 --top 20 --json --no-interactive`。只使用明确的群级字段。合成夹具可预置已汇总的统计或通过 `messages` 数组测试深度模式，不调用外部命令。

- `member_count` 取报告显式人数，`active_speakers` 取显式人数或完整消息流中的不同发言人。榜单长度不代表参与人数。参与人数大于当前人数时只展示参与人数。
- `monthly` 保留 month、total，`daily` 保留 date、total。与年总量对账成功后，年历才把缺失日期视作零。闰年展示 366 天。`hourly` 为 24 个计数，`peak_day`、`peak_month` 只保留有效年月日及数量。
- `slacking.work_pct` 为周一至周五 09:00 至 18:00 前的 45 格消息数除以整张 7×24 热力图总数，以百分数表示。不调整节假日。最高格给出 `peak_weekday`（周一为 1）与 `peak_hour`。无有效矩阵或无工作时段消息则隐藏。
- `awards` 按发言量降序，最多五个 member_id、count。群版 `top5_share` 是百分数。`group_owner` 若存在，只保留可空的 `member_id`（落入 M01–M12 时）、非负整数 `count`、可空排名 `rank` 和占比 `share`，不写群主姓名。M01 至 M12 只在这份群年报内有效。深度统计同分时按内部标识稳定排序，所有奖项共用该映射。原始 `wxid_`、会话 ID 和正文绝不写入任何文件；`review.json` 始终保持纯匿名，仅在未传 `--anonymous` 时于本机同目录另写 `names.local.json` 供 HTML/短片默认展示真实群名、群主和群友昵称。榜外得主不递补成其他人。
- `by_type` 仅允许 text、voice、image、video、emoji、file、link、quote、video_channel、miniprogram、red_packet 和 revoke 计数。`emoji` 只取官方标签词表前三。`revoked` 来自明确的撤回统计或撤回类型，不用系统消息数量替代。`revoked_peak_day` 只到日期和次数。`red_packet` 只记录 count、top_sender_id 和 top_sender_count，默认不显示。没有金额字段。

### 可选本地流式计算

仅明确获准后使用 `--deep-group`。在独立临时工作目录调用 `wxkit messages export --chat <群> --format jsonl --since YYYY-01-01 --until YYYY-12-31 --tz +08:00 --out /dev/fd/N --json --no-interactive`。N 是子进程继承的匿名管道写端，按行处理，退出即关闭管道并清理目录。无描述符支持、导出工具拒绝管道、导出不完整、乱序、时间越界或回执数量与报告不一致时放弃深度统计，不退回明文文件。基础统计显示「仅本机统计 · 未读正文 · 未上传」。启用本机正文处理后显示「仅本机统计 · 正文不留存 · 未上传」。

- `boil_days` 为消息量最高的三个日期及各自峰值小时和计数。只有逐日总量时省略小时。按当地自然分钟计算 `burst_per_min`，记录 count、date、time。`longest_silence` 为年度内相邻发言间至少两小时的最长间隔，记录小时和可用的 breaker_id。
- `special_awards` 仅留匿名得主和次数。night_owl 统计 00:00–05:59 发言，early_bird 统计每日 06:00–09:59 的第一次发言，icebreaker 统计间隔至少两小时后的首发。voice_king 计语音，media_king 计图片与自定义表情，resource_king 计文件、链接、视频号和小程序。
- `pairs` 仅在相邻消息来自不同群友、间隔至多 180 秒且两个方向都有接话时合并计数，最多三对。没有可靠成员标识时舍弃关联统计。`most_quoted` 只在引用对象有明确标识且可完整归属时计算，不从正文猜测姓名。
- `echo` 统计连续相同且不超过 12 字的文本或方括号表情，五分钟窗口内须至少三位不同群友。一次连续复读只算一个事件，「最长复读」按窗口内消息数计算。只输出 events 和 max_streak。
- `--count-words` 允许另取固定词表（含「+1」「牛」）前五项。深度模式匹配去除首尾空白的完整短句，单独启用时只在该群做年度文字搜索并按命中消息计数。夹具可预置 `hits`。不会导出原句列表。

## 群主专版（`--mode owner`）

以指定单群为范围，围绕该群群主输出纯匿名 `review.json`（含 `total_messages`、`group_total_messages`、`group_active_days`、`owner_rank`、`owner_share`、`sent_chars`、`active_days`、`longest_streak_days`、`peak_day`、`peak_month`、`hourly`、`peak_hour`、`work_pct`、`late_night_days`、`latest_night`、`monthly`、`daily`、`by_type`、`reply_median_minutes`、`reply_buckets`、`icebreaker_count`、`quoted_count`、`red_packet_count`、`partners`、`lexicon`、`emoji`）。所有真实群名、群主昵称与亲信群友昵称只写入本机同目录 `names.local.json`，不进入 `review.json`；传 `--anonymous` 可完全不写入或不载入真实名称。
