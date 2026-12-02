# wxkit

Local read-only WeChat 4.x workflow skill powered by the single-binary [`wxkit`](https://github.com/liusheng22/wxkit) CLI (macOS / Windows / Linux): query recent sessions, contacts, group members, and chat history; search messages across shards; generate anti-collapse WeChat group digests; export chats to Markdown/JSONL; and extract or batch-download favorite emojis (grouped in batches of 50 for Feishu, WeCom, or DingTalk).

面向微信 4.x 的本地只读技能，基于跨平台单文件 Rust CLI [`wxkit`](https://github.com/liusheng22/wxkit)（macOS / Windows / Linux）：支持查询最近会话、联系人与群成员、跨分片检索聊天记录、生成防微信折叠的群聊摘要、导出 Markdown/JSONL 留档，以及提取收藏表情 URL 并按 50 张分组批量导出（适配飞书/企微/钉钉，支持断点续传）。

## Prerequisites / 前置依赖

Install the `wxkit` CLI binary first (zero Python or external SQLCipher dependencies):

先安装 `wxkit` CLI 二进制（零 Python / 外部 SQLCipher 依赖）：

**macOS / Linux:**

```bash
curl -fsSL https://raw.githubusercontent.com/liusheng22/wxkit/main/scripts/install-wxkit.sh | bash
```

**Windows (cmd, Windows 10 1803+):**

```cmd
curl -fsSL https://raw.githubusercontent.com/liusheng22/wxkit/main/scripts/install-wxkit.cmd -o "%TEMP%\install-wxkit.cmd" && "%TEMP%\install-wxkit.cmd"
```

## Installation / 安装技能

```bash
npx skills add liusheng22/skills --skill wxkit
```

## Privacy & Safety / 隐私与安全边界

- **100% local & read-only**: never sends messages, never writes to `xwechat_files`, and never prints or uploads plaintext database keys.
- **100% 本地只读**：不发消息、不写微信原库、不打印或上传明文密钥。
