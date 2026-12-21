# 年度与单会话离线报告

先按[预检步骤](../../SKILL.md#预检)选定账号并检查数据库。后续命令用 `--wxid` 指定同一账号，MCP 传 `wxid`。无偏移日期默认用本机当前偏移，跨时区报告请固定 `--tz`。

确认账号、时区、年份或起止日期、会话范围和保存路径。单聊只在首次选取时解析 `username`，重试和切换模板沿用同一 ID，不能每次重新选“最近会话”。比较总数前先核对账号、`chat_username`、时间范围、时区和跳过的分片。

## 1. 获取统计

- 年度示例用 `wxkit report --year 2026 --tz +08:00 --json`。
- 单会话示例用 `wxkit report --chat "<username>" --since 2026-01-01 --until 2026-03-31 --tz +08:00 --json`。年份与起止参数互斥。多账号加 `--wxid`。
- 只解析成功命令的标准输出。即使退出码为零也要检查 `skipped_shards`。有缺口时在本机核查当次标准错误，只记录原因类别，按原范围复查。必要时用 `wxkit messages status --deep --json` 或 `wxkit messages status --chat "<username>" --json` 检查当前状态。后续深查成功不能补齐先前报告。仍有跳过时注明仅覆盖可读消息。无消息时先核对账号、时间与时区。
- `report` 只提供客观统计。未经用户要求，不读取聊天正文，不批量搜索消息生成词云。

### 按需抽取词云样本

仅当用户主动要求词云、高频词或口头禅时，由 Agent 在报告范围内按月或分时段抽样，每段最多 50 条。沿用相同账号、时区与会话筛选，分段边界避免重复。单会话加 `--chat "<username>"`，只分析本人用语加 `--sender @me`。

```sh
wxkit messages search --type text --since "<起点>" --until "<终点>" --limit 50 --json --tz +08:00
```

按实际时区调整偏移。核对每段返回条数、`has_more`、`truncated_by_bytes` 和 `skipped_shards`，记录实际样本量和覆盖缺口，无需翻页读完全部正文。

## 2. 选择报告模板

按用户偏好设置 `WXKIT_TEMPLATE`，值为文件名去掉 `.html`。未指定时仍用 `risograph-zine`。用户想换风格时，按用途推荐两三套，避免一次要求用户从九套里挑选。

所有模板沿用同一份报告数据、表情提取和本地生成流程。切换风格时复用已核验的数据，不重新查询正文或自动生成词云。

完整个人年报默认包含语音、文件、收藏、本人朋友圈和互动回顾，风格不限制数据能力。不能只把 `wxkit report` 的结果填进模板就宣告完成：这些扩展需要执行下方采集步骤。用户明确只查聊天或排除某项时缩小范围，并记录未选择的项目。新增内容必须融入各模板的正常阅读流程，不能藏在更多或明细中代替主展示。仪表版仅在完整年份的个人报告中展示这些内容，不将账号整体数据混入单会话报告。

| 模板 | 风格与用途 |
| --- | --- |
| [risograph-zine.html](../../assets/templates/risograph-zine.html) | 默认「纸上往来 · 年度票据」，纪念票头、归档印章、年度账单与集点贴纸，导出完整小票海报 |
| [editorial-gallery.html](../../assets/templates/editorial-gallery.html) | 「时光回响 · 年度画册」，个人年轮封面、逐月曲线与表情展陈，导出年轮艺术海报 |
| [dreamy-story.html](../../assets/templates/dreamy-story.html) | 「时光来信」，插画故事卡，聊天统计、语音、文件、收藏、朋友圈及互动融入逐页阅读，可逐卡保存；右上角信息图标查看说明 |
| [bold-wrapped.html](../../assets/templates/bold-wrapped.html) | 「年度彩蛋」，波普排版与扭蛋互动，每次抽取一项年度统计，适合醒目的社交分享 |
| [telemetry-dark.html](../../assets/templates/telemetry-dark.html) | 「极客遥测」，保留 v3 深浅仪表、打印、故事与三款海报，适合详细分析、单会话和自定义区间 |

以下四套保留独立主题。除 `telemetry-dark` 外，模板用于完整年份的个人报告；单会话或自定义区间仍选 `telemetry-dark`。

| 模板 | 风格与用途 |
| --- | --- |
| [cassette-mixtape.html](../../assets/templates/cassette-mixtape.html) | 「年度磁带」，A/B 面分别呈现日常往来与深夜、表情，适合完整翻阅 |
| [metro-year-map.html](../../assets/templates/metro-year-map.html) | 「聊天地铁」，月份、昼夜与往来成为线路与站点，适合地图爱好者；手机可横向拖动线网 |
| [gameboy-rpg-cartridge.html](../../assets/templates/gameboy-rpg-cartridge.html) | 「掌机卡带」，按键切换九屏年度统计，语音、文件、收藏与朋友圈融入掌机屏幕和冒险手册 |
| [retro-os-desktop.html](../../assets/templates/retro-os-desktop.html) | 「复古桌面」，多窗口统计与表情文件夹，适合复古电脑风格 |

旧名称仍可作为选择参数：`convenience-receipt` → `risograph-zine`、`dendro-year-ring` → `editorial-gallery`、`gachapon-capsule` → `bold-wrapped`。只维护合并后的主模板，旧名称不再对应重复 HTML。

### 报告维度

所有年度模板在原有总量、月度、日历、常聊对象与表情之外，补充活跃覆盖、活跃日日均、日历日日均、自然季度、一周日均与 7×24 分布、双方四档回复时长、完整消息类型、上榜会话集中度及常用表情集中度。统计模块见 `assets/report/insights.js`，不读取消息正文。

口径和后续可选维度见[年报数据维度](../annual-report-dimensions.md)。不要把上榜人数当作好友总数，把收到消息当作已读，或从回复速度推断关系亲疏。跨年比较必须先对齐账号、时区与数据覆盖。

### 语音、朋友圈、收藏与文件

完整个人年报的示例默认设置 `extensions = {"voice", "sns", "favorites", "files"}`。用户限定范围时删去相应项目，全部取消可设置 `set()`。切换风格时复用同一份扩展数据，不重复查询，也不丢弃区块。交付前逐项核对状态，不能将“模板支持”当作“数据已采集”。

- 语音：按年度分页查询语音消息，汇总收发、未知发送方、月份和有记录天数。没有可靠总时长，不用条数估算时长，不执行导出或转写。
- 朋友圈：把 `sns_user` 设置为已核对的本人精确 `username`。不要猜账号目录名的后缀，也不要把所有人的时间线当作本人动态。生成前应完成本人身份核对，无法确认时明确报告缺口；不能留着示例的 `None` 就声称朋友圈已完成。统计本机缓存里的本人动态及月份、含文字/媒体/链接的条数，不下载媒体。完整年报默认 `sns_interactions = True`；用户排除互动榜时改为 `False`。
- 收藏：按 `update_time` 统计该年更新的收藏及类型、月份，不能称为当年新增；底层兼容旧库时可能映射 `createTime`，统一使用“记录时间为收藏更新时间口径”的保守说明。
- 文件：调用 `extras files --limit 0` 获取全年汇总，不把明细条数当总数。展示收发、类型排行、已知大小、大小未知条数；合并聊天记录卡片另计，大小不是本地占用，也不去重为独立文件数。

预检需额外确认 `favorite`、`sns` 范围可读；语音与文件的这些统计来自消息元数据，不需要解码器。所有查询沿用同一账号、年份和时区，截止时间是当年最后一秒。朋友圈、收藏按实际返回条数续页，语音使用 `next_cursor`；重复页、分页上限、解析失败与分片缺口均标为部分记录。

`scripts/annual_extensions.py` 仅在内存处理查询结果，默认写入 `annual_extensions` 的是汇总计数。启用互动榜时额外保留最多五位入榜者的昵称，以及获赞/评论最多动态的日期和报告内编号；不保留微信号、动态 ID、语音正文、收藏标题/链接、文件名、朋友圈原文、评论原文或位置。失败显示不可用，不填零。完整 HTML 展示各维度；综合海报同时展示语音、文件、收藏、朋友圈和互动摘要，故事版按当前页导出。

### 朋友圈互动与简短发现

启用 `sns_interactions` 会在本人动态查询中增加 `--with-comments`，CLI 的 `comments` 数组同时含点赞与评论通知。只纳入该年发布的本人动态和同年发生的互动，按动态归属关联；不把关联通知直接当作完整评论列表。

- 点赞按每位发送者、每条动态去重，重复通知只计一次，采用该年最后留存通知的删除标记；不还原历史某日总赞数。
- 评论按动态、发送者、时间、接收者及内容合并完全重复的通知；内容只参与内存去重，不进入报告。可能合并同秒完全相同的评论，因此仍称为本机留存记录。
- 排除本人互动、已标记删除的通知和跨年通知。缺身份或无效时间的通知不算进人数，标明缺口。评论包含动态下对其他人的回复，不能称为全部直接回复本人。
- 正文分别展示“获赞最多”“评论最多”，缓存范围放入顶部信息说明，不在标题重复；并列第一明确注明，最多展示三条并列动态，零条互动不选出冠军。
- 互动者按参与的不同动态数排序，赞和评论分列，最多展示五位；参与数相同则并列。默认使用“互动者 01”等化名，关闭页面隐私开关才显示昵称。原始 HTML 保留入榜昵称，不作为脱敏分享文件。
- `skipped_notification_tables`、缺少 `comments`、解析失败或动态查询不完整会传递到互动区块；不将未知当成零，也不省略缓存限制。

所有年度模板还会从已核对的统计生成简短发现：消息最多月份、按日历天数归一的一周高峰、占比最高的消息类型，以及各扩展的高峰月份。缺字段、合计矛盾、全零或没有突出项时不凑句子；并列值如实表达，不推断情绪、关系或曝光效果。CLI 提供事实，Skill 负责这些汇总与表达。

## 3. 一次生成单文件 HTML

用 Python 3.9+ 运行以下示例。将 `WXKIT_SKILL_DIR` 指向本次实际加载的技能目录。多账号将同一组 `--wxid` 参数放入 `account`。如需单会话或区间报告，选择 `telemetry-dark` 并将 `scope` 换成第 1 节的会话和日期参数。先核对输出父目录的真实路径，含软链目标，确保位于微信源目录外。Windows 需使用受私有 ACL 保护的目录，不能用 POSIX 模式位验证 ACL。

先用 `wxkit report --year <YYYY> --tz <TZ> --json` 统计，再取 `top_sent_stickers` 前五项的 MD5，默认运行 `wxkit emoji extract --md5 "<MD5,MD5,...>" --out-dir "<临时目录>" --max-bytes 3145728 --download --json`。

本机有可用原图就直接用。只有缩略图或原图打不开时，先从微信官方图床取原图，尽量保留 GIF 动画。断网、原图失效或单张超过 3 MiB 时，先用本机缩略图，再试官方缩略图。聊天记录只在本机分析，绝不上传。只有用户明确要求纯离线生成时，才把下面的 `download` 设为 `False`，去掉 `--download`。生成的网页始终可以离线打开。

保留原始统计。可在序列化前按用户要求添加有依据的 `editorial_summary`、`highlights` 或 `topics`（每项含 `topic`，可附 `count` 和 `note`），注明抽样口径，避免人名和原文。需要显示这些补充字段时选仪表。

### 将词云写入报告

仅处理第 1 节获准抽取的样本。由 Agent 按语义分词，保留有意义的短语和口头禅，合并同义词与拼写变体，去掉口水虚词、系统 XML、人名、账号和其他可识别信息。按合并后在样本中的出现次数选取 12 至 24 个词，样本不足时只用有依据的词，不凑数。

在下方示例的 `payload = json.dumps(...)` 之前写入两个可选字段。所有模板均支持，未请求或无有效词条时省略。

- `data["word_cloud"]` 为词条数组，每项如 `{"word":"骑行","count":18,"weight":0.9,"note":"周末出行"}`。字符串 `word` 和数字 `count` 必填。可选数字 `weight` 只控制排版，省略时使用次数。可选字符串 `note` 简述语境，不引用原文。
- `data["word_cloud_scope"]` 用一句话注明时段、会话或发送者范围、实际条数和缺口，例如「抽样自 2026 年 1 至 12 月本人发送的 600 条文本消息，每月最多 50 条，非全量统计」。按实际结果填写，不套用示例数字。

开启隐私脱敏时只显示遮罩。关闭脱敏会同时显示词云及报告中的其他敏感信息。原始 HTML 保留词条与抽样说明。

### 生成示例

采集器的 `query(*args)` 必须直接返回 `json.loads(stdout)`：收藏查询返回 `list`，其他扩展查询返回 `dict`。不要返回 `(data, stderr)`、进程对象或 JSON 字符串；如需保留 stderr，在回调内单独处理。`QueryContractError` 表示生成脚本接错了接口，须修正后重跑，不能当作数据缺失或继续交付草稿。

```python
import base64
import json
import os
import re
import runpy
import stat
import subprocess
from pathlib import Path
from tempfile import TemporaryDirectory

year, tz = "2026", "+08:00"
account = []
scope = ["--year", year]
download = True
extensions = {"voice", "sns", "favorites", "files"} if "--year" in scope and "--chat" not in scope else set()
sns_user = None  # 本人经核对的精确 username，仅用于朋友圈查询
sns_interactions = True  # 完整个人年报默认包含互动；用户排除时设为 False
style = os.environ.get("WXKIT_TEMPLATE", "risograph-zine")
template_aliases = {"convenience-receipt": "risograph-zine",
                    "dendro-year-ring": "editorial-gallery",
                    "gachapon-capsule": "bold-wrapped"}
style = template_aliases.get(style, style)
annual_themes = {"risograph-zine", "editorial-gallery", "dreamy-story", "bold-wrapped",
                 "cassette-mixtape", "metro-year-map", "gameboy-rpg-cartridge", "retro-os-desktop"}
if style not in {"risograph-zine", "editorial-gallery", "dreamy-story",
                 "bold-wrapped", "telemetry-dark"} | annual_themes:
    raise ValueError("请选择官方模板")
if style in annual_themes and ("--year" not in scope or "--chat" in scope):
    raise ValueError("主题模板用于完整年份的个人报告；单会话或自定义区间请选择 telemetry-dark")
configured = os.environ.get("WXKIT_SKILL_DIR")
candidates = [Path(configured).expanduser()] if configured else [
    Path.home() / root / "skills" / "wxkit"
    for root in (".agents", ".codex", ".claude", ".gemini")
]
asset = Path("assets/templates") / (style + ".html")
skill = next((p.resolve() for p in candidates if (p / "SKILL.md").is_file()
              and (p / asset).is_file()), None)
if skill is None:
    raise FileNotFoundError("请指定 WXKIT_SKILL_DIR")
out = Path.home() / f"wxkit-{year}.html"
if out.is_symlink() or "xwechat_files" in (x.casefold() for x in out.resolve().parts):
    raise ValueError("请更换输出路径")

def query(*args):
    cmd = ["wxkit", *args, *account, "--json", "--no-interactive"]
    result = subprocess.run(cmd, capture_output=True)
    if result.returncode:
        raise RuntimeError("查询失败，请检查账号与权限")
    response = json.loads(result.stdout)
    if args[0] == "report" and response.get("skipped_shards"):
        categories = [item["reason"] for item in response.get("shard_errors", [])]
        if not categories:
            warning = result.stderr.decode("utf-8", errors="replace")
            categories = [s for s in ("源库或 WAL 持续变化", "密钥缺失或已失效", "HMAC 不匹配",
                                       "WAL 回放失败", "超时") if s in warning]
        print("跳过分片", len(response["skipped_shards"]), categories or ["原因待核实"])
    return response

data = query("report", *scope, "--tz", tz)
if style in annual_themes and (data.get("chat_username") or str(data.get("year")) != year):
    raise ValueError("返回数据与所选年度模板的范围不一致")
if "--chat" in scope and data.get("chat_username") != scope[scope.index("--chat") + 1]:
    raise ValueError("报告会话与指定 ID 不一致")
if data.get("skipped_shards"):
    print("有分片未读取，仅覆盖可读消息")
if sum(data[k] for k in ("sent", "received", "unknown_sender")) != data["total_messages"]:
    raise ValueError("收发与未知发送方合计异常")
for key in ("monthly", "daily"):
    if key not in data:
        print(f"缺少 {key}，未核对此项")
    elif sum(row["total"] for row in data[key]) != data["total_messages"]:
        raise ValueError(f"{key} 合计异常")

if extensions:
    if "--chat" in scope or "--year" not in scope or data.get("chat_username") or data.get("top_senders") is not None or str(data.get("year")) != year:
        raise ValueError("这四类扩展用于完整年份的个人报告，不将账号整体数据混入单会话或自定义区间")
    collect = runpy.run_path(str(skill / "scripts/annual_extensions.py"))["collect"]
    data["annual_extensions"] = collect(query, year, tz, extensions, sns_user=sns_user, report=data,
                                        sns_interactions=sns_interactions)
if "--year" in scope and "--chat" not in scope and not data.get("chat_username") and data.get("top_senders") is None:
    extra = data.setdefault("annual_extensions", {"year": int(year), "tz": tz, "sections": {}})
    for key in ("voice", "sns", "favorites", "files"):
        extra["sections"].setdefault(key, {"status": "not_requested"})
    if not sns_interactions and "sns" in extensions:
        extra["sections"]["sns"]["interactions"] = {"status": "not_requested"}
    print("年报扩展状态", {key: row["status"] for key, row in extra["sections"].items()})

limit = 3145728
image_info = runpy.run_path(str(skill / "scripts/sticker_image.py"))["image_info"]

top = (data.get("top_sent_stickers") or [])[:5]
wanted = {t["md5"].lower(): t for t in top if re.fullmatch("[0-9a-fA-F]{32}", t["md5"])}
if wanted:
    with TemporaryDirectory(dir=out.parent.resolve()) as tmp:
        folder = Path(tmp).resolve()
        try:
            receipt = query("emoji", "extract", "--md5", ",".join(wanted),
                            "--out-dir", str(folder), "--max-bytes", str(limit),
                            *(["--download"] if download else []))
        except (RuntimeError, ValueError):
            receipt = {}
        for item in receipt.get("items", []):
            row = wanted.get(item["md5"].lower())
            if row is None or item.get("status") != "ok" or item.get("error") or not item.get("path"):
                continue
            try:
                path = (folder / item["path"]).resolve(strict=True)
                if not path.is_relative_to(folder) or not path.is_file():
                    continue
                with path.open("rb") as file:
                    raw = file.read(limit + 1)
            except OSError:
                continue
            info = image_info(raw)
            if info and len(raw) <= limit:
                row.update(info)
                row["data_uri"] = f"data:{info['mime']};base64," + base64.b64encode(raw).decode("ascii")
    print("前五表情已嵌入", sum(bool(t.get("data_uri")) for t in top), "张")
    print("表情素材核验", [{"rank": i + 1, "mime": t.get("mime"),
                         "frames": t.get("frame_count"), "animated": t.get("animated")}
                        for i, t in enumerate(top)])

template = (skill / asset).read_text(encoding="utf-8")
token = "__WXKIT_REPORT_JSON__"
if template.count(token) != 1:
    raise ValueError("模板占位符异常")
payload = json.dumps(data, ensure_ascii=False, allow_nan=False)
payload = payload.replace("<", r"\u003c").replace(token, r"\u005f" + token[1:])
page = template.replace(token, payload, 1)
embedded = re.search(r'<script [^>]*type="application/json"[^>]*>(.*?)</script>', page, re.S)
if token in page or not embedded or json.loads(embedded[1]) != data:
    raise ValueError("报告数据校验失败")
encoded = page.encode("utf-8")
with os.fdopen(os.open(out, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), "wb") as f:
    f.write(encoded)
if os.name == "posix" and stat.S_IMODE(out.stat().st_mode) != 0o600:
    raise PermissionError("请核对报告文件权限")
if out.read_bytes() != encoded:
    raise ValueError("报告写入失败")
```

## 4. 浏览与分享

- 真实报告默认隐藏姓名、词云和朋友圈互动者昵称。故事版保存当前卡片时沿用页面隐私设置；其余模板的海报每次打开独立开启脱敏。仅当用户明确要匿名打样，且 JSON 中的姓名、群名、账号标识、词条和说明已替换成虚构内容时，才可设置 `presentation: {"sample": true, "privacy_default": false}`，让页面及海报默认展示样板名称。这只是显示设置，不是匿名化工具；不得把真实数据加上标记就公开。
- 打样数据可保留用户允许的数字，补充的词云与互动必须明确属于合成演示数据，不能假装从聊天记录提取。指定表情替换素材时保留原有排名和计数；无法核对计数时留空，不编造。`word_cloud` 缺失或为空时显示“本次未生成词云”，真实报告不得擅自读取正文补词；需要演示词云时使用虚构词条。
- GIF、动态 WebP 和 APNG 直接嵌入原始字节，不能转成单帧 PNG。用 `sticker_image.py` 核验实际帧数，不能只凭后缀或 MIME 声称动图。用户指定的表情只取到静态缩略图时如实告知，按同一素材继续查找原图，不擅自换成另一张。HTML 保留动画，PNG 海报本身是静态图片。
- 常规口径、未知发送方说明、隐私说明集中在顶部信息图标内；正文保留必要的读取失败与数据缺口提示，不反复堆放横幅。项目地址必须可点击，About 与分享区位于报告末尾。页面和海报都要核对新增维度及缺失状态。
- 年度票据可盖章和重新出票，画册可扫读年轮并切换逐月收发曲线，年度彩蛋可转动旋钮收集统计。磁带可切 A/B 面，地铁可点站点，掌机可用 A/B 或方向键翻统计屏，复古桌面可切壁纸。海报均在本地生成：故事版保存 9:16 当前卡片，其余模板支持 9:16 和 3:4 PNG。
- 在分享区保存 PNG 或点「复制年报提示词」。卡片剧场可左右滑动，表情包有独立故事页，最后一页可复制提示词。二维码和页脚指向项目主页。打开 HTML 时不请求外部资源。
- GIF 在网页内播放。缺图或加载失败时显示「暂未取图」，保留排名和次数，无相关字段则隐藏展区。页面脱敏不移除原始 JSON 或图片，分享前检查预览。
- 以下操作适用于 `telemetry-dark`。

- 默认石墨暗夜，可切换瓷白浅色，打印自动白底。悬停或点按指纹和星盘查看小时读数。生命线按周一对齐，保留首尾不足一周的日期。可以只看发出量、比较月度收发或查看工作日与周末日均曲线。字数参照按页面标明的近似字数换算。
- 私聊本人和对方各用自己的四档回复次数之和作分母。无样本时显示空缺。社交榜单可切换私聊、群聊和总榜，单会话仅列发言人。旧数据缺少日历、字数或分桶时，相关内容隐藏或标为缺失。
- 选择「播放年度故事」浏览八帧。点击左右区域、左右滑动或用方向键翻页，空格暂停或继续，Esc 退出。系统偏好减少动态效果时默认暂停。终幕可直接打开海报工坊。
- 截图前开启「隐私脱敏」。页面与故事使用一致的挚友、群聊和发言人代号，隐藏可选摘要与话题。原始 HTML 仍含嵌入的 JSON，勿将其当成脱敏副本。检查方括号标签及其他可识别信息后再分享。
- 「分享海报」每次打开都独立开启脱敏。选择墨夜指纹签、年度热敏小票或瑞士画报白，再选 9:16（1080×1920）或 3:4（1080×1440）。核对预览后点击「保存高清 PNG」，由浏览器 Canvas 本地生成。手动关闭脱敏可能显示真名。

## 5. 交付

确认日期、时区和会话范围。以下三项应分别等于 `total_messages`，缺字段时注明未核项，切勿自行补造统计。

1. `sent + received + unknown_sender`。未知发送方仅在大于零时显示第三段和图例。
2. `sum(monthly[].total)`。
3. `sum(daily[].total)`。逐日合计包含未知发送方。

核对输出权限、占位符已替换和 JSON 回读一致性。完整个人年报还须核对 `annual_extensions.sections` 的四项状态及朋友圈互动状态：未选择、未采集、读取失败、部分记录和确实为零必须区分。缺少扩展时，模板只会显示缺口；语音、文件最多从主报告类型统计回退到条数，不能据此声称扩展完整。汇报文件路径、核验结果和缺口。默认仅本地交付，不上传或转发。

维护模板时用合成数据验证：`python3 -m unittest discover -s skills/wxkit/tests`。修改共用统计或样式后运行 `python3 skills/wxkit/scripts/build-annual-templates.py`，将其嵌回全部独立 HTML；用 `--check` 检查是否同步。计算口径测试：`node --test skills/wxkit/tests/test_annual_insights.mjs`。浏览器验证见 `skills/wxkit/tests/verify_annual_templates.mjs`，使用 Node.js 22+ 和 Chrome；可用 `CHROME_PATH` 指定浏览器可执行文件。无需真实微信数据。
