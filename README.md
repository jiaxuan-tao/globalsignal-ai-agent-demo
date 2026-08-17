# GlobalSignal

一个面向海外内容运营人员的公开信号工作台：从公开 AI/市场情报信号中识别是否值得跟进，学习对标账号的内容机制，并把结果送往人工审核池。

## 本地运行

```bash
cd /Users/taojiaxuan/Documents/Codex/2026-08-17/https-www-zhipin-com-job-detail/outputs/GlobalSignal
npm test
npm start
```

打开 `http://localhost:3000`。将 `.env.example` 复制为 `.env` 后填入 `DEEPSEEK_API_KEY`，Key 不会被浏览器端或 Git 读取。

## 两条独立工作流

1. **Discover signals**：展示至少三类公开信号、来源链接、抓取时间、可解释评分与“跟进/复核/跳过”判断。
2. **Learn from benchmarks**：展示三个公开 X 对标账号及其内容机制、公开互动代理指标、可借鉴边界和不可照搬提示。

两条工作流共享 **Review pool**。人工接受/拒绝会改变相应主题的偏好权重；重新查看热点时可以观察到评分变化。产品不自动发布、不登录或操作 X 账号。

## 数据与边界

- 真实公开快照、原始链接和抓取时间见 [docs/DATA_PROVENANCE.md](docs/DATA_PROVENANCE.md)。
- X 的互动数据是公开代理指标，不包含曝光量，不应解释为真实分发效率。
- 对标快照当前每账号一条，用于演示机制；扩展版本应采集 6–8 条并在账号内做相对表现排序。
- 模型只生成基于输入事实的内容角度和英文候选；评分、状态和审核记录由确定性规则处理。

## 笔试验收映射

| 要求 | 实现 |
|---|---|
| 至少三类公开来源、去重/排序 | `data/signals.json`、`src/domain.mjs`、`/api/signals` |
| 热点判断、英文候选、进入待审核 | 热点卡、DeepSeek 服务端模块、Review pool |
| 三类对标账号、机制与差异化边界 | `data/benchmarks.json`、Benchmark 页面 |
| 采纳/驳回改变后续行为 | `/api/review`、`applyFeedback`、热点重新评分 |
| 人工发布门禁 | UI 与 API 仅到审核状态；无发布接口 |

## 验证

`npm test` 覆盖评分、反馈变化、来源元数据、API 合约、页面入口与密钥失败保护。
