# Codex Navigator · 长对话导航

> Codex Desktop 长对话导航层：提问目录 / 大纲 / 书签 / 阅读位置 / 搜索。本机 SQLite 只读索引，不存对话正文、不改动官方应用。非官方项目。

## 这是什么

给 Codex Desktop（ChatGPT.app）的长对话加一层导航：把一次会话里的每个提问做成目录，支持大纲视图、书签、记住阅读位置，以及跨会话搜索。

## 三条设计约束

- **只读**：通过本机 SQLite 建索引，不写官方应用的数据
- **只存锚点**：索引里只有提问位置等锚点，**不存对话正文**
- **不改动官方应用**：不注入、不修改 ChatGPT.app 本体

## 状态

- **阶段**：可用（原生额度栏、导航增强、独立重启入口；已移除模型来源切换器）
- **已知缺口**：非官方方案，官方接口变动可能影响兼容性

模型及推理强度使用 Codex 原生菜单选择。Navigator 不再提供模型来源切换、Go 用量查询或模型配置写入。侧栏额度上方的重启按钮需要在 5 秒内点击两次确认，会中断运行任务并通过 Navigator 重新打开应用。

升级无需改写现有配置、删除 Keychain 凭据或历史聊天。若之前使用 Go 来源，应先核对并恢复原生配置；不要删除仍被配置引用的模型目录。已有 Go 聊天的服务归属不会因此自动迁移。

## 结构

```text
packages/   核心与界面包
plugins/    宿主插件
tools/      配套工具
scripts/    构建与校验脚本
docs/       设计与实现记录
tests/      测试
```

## 开发

```bash
npm install
npm test
```

## 免责声明

非官方项目，与 OpenAI 无关联。

<!-- readme-skeleton: 顶部为统一骨架，其下为原文，未删减 -->

---


> **EN:** A local, read-only navigation & archive layer for long Codex Desktop (ChatGPT.app) threads — prompt index, outline, bookmarks, reading position and search, stored as anchors (ids / hashes / short titles) in a local SQLite. The official app is never modified or injected; jumping inside the official window stays a gated, opt-in future step and is disabled today. MIT licensed. Unofficial, no affiliation with OpenAI or Explodex.

Codex Desktop **长对话导航增强**。不是主题、不是 launcher、不是 AI assistant。

标准体验（后续 Phase）：右侧可折叠 Navigator — Prompt 导航 / Outline / Bookmark / 阅读位置 / Viewport lock / Search / Jump Latest。

落地标准：真实 Thread/Turn 锚点、阅读恢复、书签。本机索引页读 `~/.codex/thread_history_*.sqlite` 的 id，写入 `navigator.sqlite`。官方 ChatGPT 窗口里点目录**还不会滚动**（未注入 Explodex）。假对话预览只留给开发：`/tools/panel-preview.html`。

预览采用 Codex 相邻的系统字体与灰阶界面。目录条依据本机原生组件的静态证据独立复刻：逐条横线、悬停相邻展开、预览和点击定位；阅读控制与搜索在独立预览内验证。实现及真实窗口接入边界见 [docs/NATIVE_NAVIGATION_IMPLEMENTATION.md](docs/NATIVE_NAVIGATION_IMPLEMENTATION.md)。

## 红线

- **不修改、不解包、不 patch、不重签名** `/Applications/Codex.app` 或本机实际的 Codex Desktop 包 `/Applications/ChatGPT.app`
- **不触摸** ChatGPT / Codex 登录仓库、keychain、session cookie、auth token
- **不改写** Codex 对话正文数据库。Navigator 只存 thread/turn/item id、hash、offset、title
- **不写死** 密钥
- 若 Explodex 注入会影响 Codex 正常功能：**立刻停用**，直接打开 ChatGPT.app

## 本机事实（2026-09-12 探测）

| 项 | 值 |
| --- | --- |
| `/Applications/Codex.app` | **不存在** |
| Codex Desktop 实际路径 | `/Applications/ChatGPT.app` |
| Bundle ID | `com.openai.codex` |
| 版本 | `26.908.40834` (build `8881`) |
| Explodex | **未安装**（无 CLI、无 `Explodex.app`、无 `~/.explodex`） |
| Explodex 官方仓库 | https://github.com/dan-dr/explodex |
| 钉住的 npm | `explodex@0.2.2` |
| Homebrew `Codex` | 终端 CLI（cask `codex`），**不是** Desktop UI |

Explodex 文档要求 `/Applications/Codex.app`。本机 OpenAI 已把同一 Electron 包装成 ChatGPT.app。本项目 **不会** 在 `/Applications` 下创建 Codex.app 别名。

## 安装（开发）

```sh
cd /path/to/Codex_UI
npm install
npm test
npm run init-data-dir   # 创建 ~/Library/Application Support/CodexNavigator/navigator.sqlite
```

可选：把插件文件拷到 Explodex 用户目录（**仍不启动、不注入**）：

```sh
npm run build
bash scripts/install-plugin.sh
```

**不要**全局安装或运行 Explodex（用户已选择无注入）。独立预览（不碰 Codex）：

```sh
npm run land             # 手动、短时只读 ~/.codex 对话库，写入 navigator.sqlite 后退出
npm run preview          # 127.0.0.1：只读 navigator.sqlite，不再打开 ~/.codex
```

## 日常使用（三步）

1. `npm run land` —— 短时只读扫描 `~/.codex/thread_history_*.sqlite`，把最近一个合格 thread 的锚点写入 `navigator.sqlite` 后退出。**索引是快照**：有新对话后重跑（`npm run land:all` 可索引全部 thread）。
2. `npm run preview` —— 启动仅绑 127.0.0.1 的服务（Ctrl+C 停止）。
3. 打开 `http://127.0.0.1:8765/tools/desktop-index.html` 管理**真实索引**（浏览 / 标题搜索 / 书签 / 阅读位置 / 复制定位辅助）；或 `/tools/panel-preview.html` 看全功能预览（fixture 假数据）。

注意：官方 ChatGPT 窗口内点目录**不会跳转**（注入未接，by design）。用索引页的「复制标题」到官方窗口 ⌘F 定位，或「复制路由」留存 thread 地址。

## 禁用 / Safe Mode

见 [docs/SAFE_MODE.md](docs/SAFE_MODE.md)。最短路径：

1. 不要运行 `explodex`，不要打开 `Explodex.app`
2. 直接打开 `/Applications/ChatGPT.app`
3. 若已安装用户插件：删掉 `~/.explodex/plugins/codex-navigator`

## 验证本体没被改

```sh
bash scripts/verify-codex-untouched.sh
```

## 目录

```
packages/core/          adapter / 锚点 / Follow / Outline / Search / Bookmarks / SQLite
packages/preview/       独立预览（多 thread fixture + 假对话区）
packages/plugin/        面板 UI + Explodex 入口（默认不注入；lock 默认 no-op）
vendor/explodex-sdk/    官方 d.ts 快照
docs/                   架构 / PHASE2_PLAN / PHASE3_TO_9_PLAN / Safe Mode
backups/                本地校验备份（不入库）
```

## 许可证与关系

MIT，见 [LICENSE](./LICENSE)。
与 OpenAI / Explodex 均无官方关系。Explodex：[dan-dr/explodex](https://github.com/dan-dr/explodex)。
