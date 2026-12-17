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

按用户偏好设置 `WXKIT_TEMPLATE`，值为文件名去掉 `.html`。未指定时推荐第一套。

| 模板 | 风格与用途 |
| --- | --- |
| [risograph-zine.html](../../assets/templates/risograph-zine.html) | 默认「纸上往来」，孔版印刷、纪念票和贴纸墙，适合收藏 |
| [editorial-gallery.html](../../assets/templates/editorial-gallery.html) | 「时光回响」，柔光画框与花卉插画，适合安静翻阅 |
| [dreamy-story.html](../../assets/templates/dreamy-story.html) | 「时光来信」，八幕情绪卡片，适合手机逐卡浏览和保存 |
| [bold-wrapped.html](../../assets/templates/bold-wrapped.html) | 「WXKIT WRAPPED」，撞色杂志与贴纸徽章，适合醒目的社交分享 |
| [telemetry-dark.html](../../assets/templates/telemetry-dark.html) | 「极客遥测」，保留 v3 深浅仪表、打印、故事与三款海报，适合详细分析、单会话和自定义区间 |

## 3. 一次生成单文件 HTML

用 Python 3.9+ 运行以下示例。将 `WXKIT_SKILL_DIR` 指向本次实际加载的技能目录。多账号将同一组 `--wxid` 参数放入 `account`。如需单会话或区间报告，选择 `telemetry-dark` 并将 `scope` 换成第 1 节的会话和日期参数。先核对输出父目录的真实路径，含软链目标，确保位于微信源目录外。Windows 需使用受私有 ACL 保护的目录，不能用 POSIX 模式位验证 ACL。

先用 `wxkit report --year <YYYY> --tz <TZ> --json` 统计，再取 `top_sent_stickers` 前五项的 MD5，默认运行 `wxkit emoji extract --md5 "<MD5,MD5,...>" --out-dir "<临时目录>" --max-bytes 3145728 --download --json`。

本机有可用原图就直接用。只有缩略图或原图打不开时，先从微信官方图床取原图，尽量保留 GIF 动画。断网、原图失效或单张超过 3 MiB 时，先用本机缩略图，再试官方缩略图。聊天记录只在本机分析，绝不上传。只有用户明确要求纯离线生成时，才把下面的 `download` 设为 `False`，去掉 `--download`。生成的网页始终可以离线打开。

保留原始统计。可在序列化前按用户要求添加有依据的 `editorial_summary`、`highlights` 或 `topics`（每项含 `topic`，可附 `count` 和 `note`），注明抽样口径，避免人名和原文。需要显示这些补充字段时选仪表。

### 将词云写入报告

仅处理第 1 节获准抽取的样本。由 Agent 按语义分词，保留有意义的短语和口头禅，合并同义词与拼写变体，去掉口水虚词、系统 XML、人名、账号和其他可识别信息。按合并后在样本中的出现次数选取 12 至 24 个词，样本不足时只用有依据的词，不凑数。

在下方示例的 `payload = json.dumps(...)` 之前写入两个可选字段。五套模板均支持，未请求或无有效词条时省略。

- `data["word_cloud"]` 为词条数组，每项如 `{"word":"骑行","count":18,"weight":0.9,"note":"周末出行"}`。字符串 `word` 和数字 `count` 必填。可选数字 `weight` 只控制排版，省略时使用次数。可选字符串 `note` 简述语境，不引用原文。
- `data["word_cloud_scope"]` 用一句话注明时段、会话或发送者范围、实际条数和缺口，例如「抽样自 2026 年 1 至 12 月本人发送的 600 条文本消息，每月最多 50 条，非全量统计」。按实际结果填写，不套用示例数字。

开启隐私脱敏时只显示遮罩。关闭脱敏会同时显示词云及报告中的其他敏感信息。原始 HTML 保留词条与抽样说明。

### 生成示例

```python
import base64
import json
import os
import re
import stat
import subprocess
from pathlib import Path
from tempfile import TemporaryDirectory

year, tz = "2026", "+08:00"
account = []
scope = ["--year", year]
download = True
style = os.environ.get("WXKIT_TEMPLATE", "risograph-zine")
if style not in {"risograph-zine", "editorial-gallery", "dreamy-story",
                 "bold-wrapped", "telemetry-dark"}:
    raise ValueError("请选择官方模板")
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

limit = 3145728
def image_type(raw):
    if raw.startswith((b"GIF87a", b"GIF89a")):
        return "image/gif"
    if raw.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if raw.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if raw.startswith(b"RIFF") and raw[8:12] == b"WEBP":
        return "image/webp"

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
            mime = image_type(raw)
            if mime and len(raw) <= limit:
                row["mime"] = mime
                row["data_uri"] = f"data:{mime};base64," + base64.b64encode(raw).decode("ascii")
    print("前五表情已嵌入", sum(bool(t.get("data_uri")) for t in top), "张")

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

- 在分享区保存 PNG 或点「复制年报提示词」。卡片剧场可左右滑动，表情包在第七幕，最后一页可复制提示词。二维码和页脚指向项目主页。打开 HTML 时不请求外部资源。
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

核对输出权限、占位符已替换和 JSON 回读一致性。汇报文件路径、核验结果和分片覆盖缺口。默认仅本地交付，不上传或转发。
