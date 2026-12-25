# Theta Dashboard — Agent 操作指南

本项目是一个 GitHub Pages 上的个人看板仓库。它只负责**消费 `theta-data` 的上游 JSON 并生成 `index.html`**。

数据格式、持仓编辑规则、端到端时序以 `theta-data/README.md` 为准；本文件只说明 dashboard 自己的构建和发布职责。

---

## 输入约定

本仓库构建时读取三个上游文件：

- `published/ibkr-latest.json`：IBKR broker-only 当前持仓、现金与 T4 元数据；当前仓位唯一事实源
- `portfolio_data.json`：已实现交易、周度汇总等历史展示投影
- `market_data.json`：与 brokerAsOf 同一交易日的收盘行情

构建会验证 published 快照的发布者、IBKR authority、reconciliation、sync gate、
日期绑定和 `stateSha256`。任一失败或 `market_data.latestDate != brokerAsOf` 时构建
直接失败，绝不退回 `portfolio_data.json` 冒充当前持仓。

`src/build.js` 的查找顺序如下：

1. `THETA_DATA_DIR`
2. dashboard 仓库根目录下的本地覆盖文件
3. 默认同级目录 `../theta-data`

如果要修改交易记录或持仓，请先去 `theta-data` 仓库更新 Markdown 并重新生成 JSON。

---

## 本地构建

先确保上游 JSON 已经准备好：

```bash
cd /Users/kyx/Documents/theta-data
node scripts/build_portfolio.js
```

然后在 dashboard 仓库构建：

```bash
cd /Users/kyx/Documents/theta-dashboard
export DASHBOARD_PASS="你的密码"
export THETA_DATA_DIR="../theta-data"
node src/build.js
```

如果只想做本地深度分析页，不需要密码：

```bash
cd /Users/kyx/Documents/theta-dashboard
export THETA_DATA_DIR="../theta-data"
node src/build-local.js
```

便捷命令：

- `./build.sh` 只生成 `index.html`
- `./build.sh --local` 只生成本地分析页 `local-analytics.html`
- `./build.sh --all` 同时生成 `index.html` 和 `local-analytics.html`
- `./build.sh --push` 生成后提交并推送 `index.html`

---

## CI 行为

- `theta-dashboard/.github/workflows/build.yml` 在以下情况下运行：
  - 收到 `repository_dispatch(data-updated)`
  - 手工 `workflow_dispatch`
  - `main` 上的构建代码、模板、测试或 workflow 发生变化
- 自动数据重建来自 `theta-data` 推送新的 `published/ibkr-latest.json`、
  `portfolio_data.json` 或 `market_data.json`
- CI 在构建前运行 `node src/build-readiness.js`，复用同一份 `theta-data`
  checkout 的 `scripts/lib/market_time.js` XNYS 日历。测试也需要该 checkout，
  可通过 `THETA_DATA_DIR` 指定；本地默认使用同级 `../theta-data`。
- 两份输入都达到最近已完成的 XNYS session 才构建。收盘后只有上一 session
  的正常延迟会暂缓（包括任一输入先到、或两份输入都还没更新），在 Actions
  notice 和 summary 中记录日期及截止时间，并跳过构建和发布。
- 等待截止是该 session 次日 19:00 Asia/Singapore（11:00 UTC），给现有
  16:00 主采集及 17:00 补偿采集留出窗口，并覆盖 `--deadline-et 05:30`
  的重试上限（夏令时为新加坡 17:30、冬令时为 18:30）及额外半小时。
  周末和假日不会延长截止时间。
  更旧、未来、非法日期或无效 broker authority / reconciliation / hash 立即失败；
  截止后未对齐也失败。原有构建日期校验继续执行。
- GitHub Actions 每周二至周六 11:00 UTC 复查，即使采集失败后没有 push 事件，
  仍能显示 stale failure；Actions 定时运行可能延迟，手工运行同样执行上述检查。
  这项复查不修改采集机器的系统定时任务，不抓取 Flex，也不修改数据。
- 同仓库 PR 运行独立 `Validate Dashboard`，只检出上游共享日历并用合成数据
  验证契约、等待/超时及加密构建；不使用生产密码，不发布页面。外部 fork 因无法
  读取私有上游而跳过该 job。可在功能分支手工运行 Build & Deploy 验证真实输入的
  readiness；只有 `refs/heads/main` 且 `ready=true` 才能提交和推送页面。

---

## 本仓库职责文件

| 文件 | 说明 |
| --- | --- |
| `src/build.js` | 读取上游 JSON、校验、补充市场数据、加密并生成页面 |
| `src/build-local.js` | 读取上游 JSON、校验并生成本地分析页，不加密 |
| `src/validate.js` | 在加密前校验上游 `portfolio_data.json` |
| `src/data-loader.js` | 共享数据入口，验证/映射 broker-only 当前仓位并补充市场数据 |
| `src/encrypt.js` | AES-256-GCM 加密模块 |
| `template.html` | 页面模板 |
| `local-template.html` | 本地分析页模板 |
| `assets/` | 页面用的 Chart.js 4.4.0（npm 包里的 `dist/chart.umd.js`，去掉了 sourcemap 注释）；页面不从外部网站加载脚本 |
| `index.html` | 构建产物，提交到 GitHub Pages |
| `local-analytics.html` | 本地分析产物，仅供本机打开，默认忽略不提交 |
| `build.sh` | 本地构建和可选推送脚本 |

---

## 本地覆盖和调试

- `portfolio_data.json` 和 `market_data.json` 可以临时放在仓库根目录做本地覆盖
- 这两个文件默认都被 `.gitignore` 排除，不应提交
- `local-analytics.html` 也是本地专用产物，默认忽略不提交
- `published/ibkr-latest.json` 用于覆盖当前 `openPositions`、`idlePositions`、现金和截至日
- `market_data.json` 用于补齐 `openPositions` 的 `lastPrice`、`bufferDollar` 和 `bufferPct`
- 同时也会补齐 `idlePositions` 的 `lastPrice`、`marketValue` 和 `unrealized` 数据，供本地分析页使用

Buffer 计算：

| 类型 | 公式 | 正值含义 |
| --- | --- | --- |
| CC | `strike - lastPrice` | 股价低于行权价 |
| CSP | `lastPrice - strike` | 股价高于行权价 |

---

## 安全注意事项

- 永远不要硬编码 `DASHBOARD_PASS`
- 没有密码，页面里的组合数据只会以加密 payload 形式存在
