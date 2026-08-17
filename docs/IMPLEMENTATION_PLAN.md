# GlobalSignal Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `executing-plans` to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 构建一个可本地运行的 GlobalSignal Demo，分别演示热点发现和对标学习，并通过统一审核池展示可观察的反馈闭环。

**Architecture:** 采用零构建依赖的 Node.js 本地 Web 应用：`server.mjs` 提供静态页面、JSON API 和安全的 DeepSeek 服务端调用；浏览器端以原生 ES module 渲染单页工作台。真实公开信息以带来源 URL 与抓取时间的 JSON 快照作为稳定基线；运行时刷新或模型调用失败时，产品明确回退而不伪装实时结果。

**Tech Stack:** Node.js 20+、原生 `node:test`、原生 `fetch`、HTML/CSS/JavaScript、DeepSeek OpenAI-compatible API。

## Global Constraints

- 仅使用公开信息；每条信号和对标帖文必须保留来源 URL 与抓取时间。
- 两条工作流必须独立进入、独立展示输入—处理—输出，但共享审核池与反馈偏好。
- 不登录、不发布、不操作任何真实 X 账号；产品停在人工审核前。
- `DEEPSEEK_API_KEY` 只能从本地 `.env` 读取，绝不能进入浏览器、日志、截图或 Git。
- 默认运行模型为 `deepseek-v4-flash`，显式 `thinking: disabled`；模型失败时 UI 显示失败状态并保留规则结果。
- 热点评分固定为：相关性 30、时效性 20、来源可信度 20、潜在影响 15、差异化空间 15；风险为扣分或硬拦截。
- 所有新增行为必须先有一个会正确失败的 `node --test` 测试。
- 不部署、提交或推送；本阶段只交付本地运行 Demo 和演示材料。

---

## 文件结构

```text
GlobalSignal/
├── .env.example                 # 环境变量名与安全说明
├── .gitignore                   # 忽略 .env 与运行时反馈文件
├── package.json                 # start/test 脚本，无第三方依赖
├── server.mjs                   # 静态服务、API、DeepSeek 服务端代理
├── src/
│   ├── domain.mjs               # 评分、去重、反馈权重、相似度与状态规则
│   ├── repository.mjs           # 快照读取、运行时反馈持久化与缓存元数据
│   └── deepseek.mjs             # 结构化模型调用与安全失败封装
├── data/
│   ├── signals.json             # 三类真实公开热点信号快照
│   ├── benchmarks.json          # 三类真实公开 X 账号及近期帖文快照
│   └── feedback.json             # 初始为空的本地审核反馈状态
├── public/
│   ├── index.html               # 单页工作台骨架
│   ├── app.js                   # 两工作流、审核池和 API 交互
│   └── styles.css               # 演示级视觉与响应式布局
├── tests/
│   ├── domain.test.mjs          # 纯规则行为测试
│   ├── repository.test.mjs      # 数据真实性字段与反馈持久化测试
│   └── server.test.mjs          # API 合约与 API Key 不泄露测试
├── README.md                    # 运行、数据说明、题目映射、局限
└── docs/
    ├── DATA_PROVENANCE.md       # 每项真实数据的来源、URL、抓取时间与用途
    ├── DEMO_SCRIPT.md           # 三分钟讲稿与点击路径
    └── INTERVIEW_QA.md          # 面试追问与回答边界
```

## Task 1: 建立可运行骨架与测试命令

**Files:**
- Create: `outputs/GlobalSignal/package.json`
- Create: `outputs/GlobalSignal/.gitignore`
- Create: `outputs/GlobalSignal/.env.example`
- Create: `outputs/GlobalSignal/server.mjs`
- Create: `outputs/GlobalSignal/tests/server.test.mjs`

**Interfaces:**
- Produces: `createServer({ rootDir, env })`，返回 Node `http.Server`。
- Produces: `npm start` 启动 `http://localhost:3000`；`npm test` 运行 `node --test`。

- [ ] **Step 1: 写出失败的服务健康检查测试。**

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from '../server.mjs';

test('GET /api/health returns the local demo status', async () => {
  const server = createServer({ rootDir: process.cwd(), env: {} });
  await new Promise((resolve) => server.listen(0, resolve));
  const { port } = server.address();
  const response = await fetch(`http://127.0.0.1:${port}/api/health`);
  assert.deepEqual(await response.json(), { status: 'ok', mode: 'local-demo' });
  await new Promise((resolve) => server.close(resolve));
});
```

- [ ] **Step 2: 运行失败测试。**

Run: `node --test tests/server.test.mjs`  
Expected: `ERR_MODULE_NOT_FOUND`，因为 `server.mjs` 尚不存在。

- [ ] **Step 3: 最小实现服务、脚本和密钥边界。**

```js
// server.mjs
import http from 'node:http';

export function createServer() {
  return http.createServer((request, response) => {
    if (request.url === '/api/health') {
      response.writeHead(200, { 'content-type': 'application/json' });
      response.end(JSON.stringify({ status: 'ok', mode: 'local-demo' }));
      return;
    }
    response.writeHead(404).end();
  });
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  createServer().listen(3000, () => console.log('GlobalSignal: http://localhost:3000'));
}
```

```json
{"type":"module","scripts":{"start":"node server.mjs","test":"node --test"}}
```

`.env.example` 只包含 `DEEPSEEK_API_KEY=` 与 `DEEPSEEK_MODEL=deepseek-v4-flash`；`.gitignore` 包含 `.env` 和 `data/feedback.runtime.json`。

- [ ] **Step 4: 验证通过。**

Run: `npm test`  
Expected: `1` test passed，`0` failed。

## Task 2: 锁定可解释评分、去重与反馈更新规则

**Files:**
- Create: `outputs/GlobalSignal/src/domain.mjs`
- Create: `outputs/GlobalSignal/tests/domain.test.mjs`

**Interfaces:**
- Produces: `scoreSignal(signal, preferences): { total, decision, factors, riskFlags }`。
- Produces: `dedupeSignals(signals): Signal[]`。
- Produces: `applyFeedback(preferences, feedback): Preferences`。
- Produces: `similarityRisk(candidate, references): { level, matchedPhrases, score }`。

- [ ] **Step 1: 写出评分和反馈改变排序的失败测试。**

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { applyFeedback, scoreSignal } from '../src/domain.mjs';

const signal = {
  id: 's-1', topic: 'AI research release', relevance: 0.9, freshness: 0.8,
  credibility: 1, impact: 0.7, differentiation: 0.8, risk: 0
};

test('scores an evidence-backed signal as worth following', () => {
  const result = scoreSignal(signal, { topicWeights: {} });
  assert.equal(result.total, 86);
  assert.equal(result.decision, 'follow');
});

test('accepted feedback raises the next score for the same topic', () => {
  const before = scoreSignal(signal, { topicWeights: {} }).total;
  const preferences = applyFeedback({ topicWeights: {} }, { topic: signal.topic, action: 'accepted' });
  const after = scoreSignal(signal, preferences).total;
  assert.ok(after > before);
});
```

- [ ] **Step 2: 运行失败测试。**

Run: `node --test tests/domain.test.mjs`  
Expected: import error，因为 `src/domain.mjs` 尚不存在。

- [ ] **Step 3: 最小实现确定性规则。**

```js
const weights = { relevance: 30, freshness: 20, credibility: 20, impact: 15, differentiation: 15 };

export function scoreSignal(signal, preferences) {
  const base = Object.entries(weights).reduce((sum, [key, weight]) => sum + signal[key] * weight, 0);
  const uplift = preferences.topicWeights[signal.topic] ?? 0;
  const total = Math.max(0, Math.min(100, Math.round(base + uplift - signal.risk)));
  return { total, decision: total >= 70 ? 'follow' : total >= 50 ? 'review' : 'skip', factors: weights, riskFlags: signal.risk ? ['risk'] : [] };
}

export function applyFeedback(preferences, feedback) {
  const delta = feedback.action === 'accepted' ? 4 : -4;
  return { ...preferences, topicWeights: { ...preferences.topicWeights, [feedback.topic]: (preferences.topicWeights[feedback.topic] ?? 0) + delta } };
}
```

完成后补充 `dedupeSignals`（按规范化 URL 与标题）和 `similarityRisk`（短语重合为审核提示）。

- [ ] **Step 4: 验证通过。**

Run: `node --test tests/domain.test.mjs`  
Expected: 所有测试通过；其中第 2 项明确验证反馈改变下一次分数。

## Task 3: 准备真实公开快照与来源审计

**Files:**
- Create: `outputs/GlobalSignal/data/signals.json`
- Create: `outputs/GlobalSignal/data/benchmarks.json`
- Create: `outputs/GlobalSignal/data/feedback.json`
- Create: `outputs/GlobalSignal/src/repository.mjs`
- Create: `outputs/GlobalSignal/tests/repository.test.mjs`
- Create: `outputs/GlobalSignal/docs/DATA_PROVENANCE.md`

**Interfaces:**
- Produces: `loadSignals(rootDir): Signal[]`、`loadBenchmarks(rootDir): BenchmarkAccount[]`、`loadFeedback(rootDir): FeedbackState`。
- Requires: 每个 signal 有 `sourceName`、`sourceUrl`、`capturedAt`；每个 post 有 `url`、`capturedAt`、`metrics`。

- [ ] **Step 1: 先写快照真实性字段的失败测试。**

```js
test('rejects a signal without a source URL or capture time', () => {
  assert.throws(() => validateSignal({ id: 'missing-evidence' }), /sourceUrl.*capturedAt/);
});

test('accepts a benchmark post with public evidence metadata', () => {
  assert.doesNotThrow(() => validateBenchmarkPost({
    url: 'https://x.com/example/status/1', capturedAt: '2026-08-17T09:00:00+08:00', metrics: { likes: 1, replies: 0, reposts: 0 }
  }));
});
```

- [ ] **Step 2: 运行失败测试。**

Run: `node --test tests/repository.test.mjs`  
Expected: import error，因为数据仓储尚不存在。

- [ ] **Step 3: 选择并记录真实公开数据。**

每条热点选择一条可直接打开的公开页面，三条来源类别不得相同；每条对标帖文保存公开 URL、账号、文本摘录、发布时间（可得时）、公开互动值与本地抓取时间。`DATA_PROVENANCE.md` 对每一条记录写明“来源类型、URL、抓取时间、用于哪个工作流、为何适合 Demo”。若某个 X 页面不稳定，仍保留其原始 URL 和已记录的真实快照，不在 UI 中声称实时获取。

- [ ] **Step 4: 最小实现读取与验证。**

```js
export function validateSignal(signal) {
  if (!signal.sourceUrl || !signal.capturedAt) throw new Error('signal requires sourceUrl and capturedAt');
}
export function validateBenchmarkPost(post) {
  if (!post.url || !post.capturedAt || !post.metrics) throw new Error('benchmark post requires url, capturedAt and metrics');
}
```

- [ ] **Step 5: 验证通过。**

Run: `node --test tests/repository.test.mjs`  
Expected: 数据缺证据时失败、真实快照字段完整时通过。

## Task 4: 实现安全的 API、缓存降级与模型生成

**Files:**
- Create: `outputs/GlobalSignal/src/deepseek.mjs`
- Modify: `outputs/GlobalSignal/server.mjs`
- Modify: `outputs/GlobalSignal/tests/server.test.mjs`

**Interfaces:**
- Produces: `POST /api/signals`、`GET /api/benchmarks`、`GET /api/review`、`POST /api/review`、`POST /api/generate`。
- Produces: `generateContent({ signal, benchmarkInsights }, env, fetchImpl): Promise<{ status, content?, error? }>`。
- Security condition: 所有 `/api/*` 返回体中均不得包含 `DEEPSEEK_API_KEY`。

- [ ] **Step 1: 写出模型失败降级与密钥不泄露的失败测试。**

```js
test('returns a visible model failure without exposing the API key', async () => {
  const result = await generateContent({ signal: { title: 'x' }, benchmarkInsights: [] },
    { DEEPSEEK_API_KEY: 'secret-key', DEEPSEEK_MODEL: 'deepseek-v4-flash' },
    async () => { throw new Error('network down'); });
  assert.equal(result.status, 'unavailable');
  assert.equal(JSON.stringify(result).includes('secret-key'), false);
});
```

- [ ] **Step 2: 运行失败测试。**

Run: `node --test tests/server.test.mjs`  
Expected: named export error，因为 `generateContent` 尚不存在。

- [ ] **Step 3: 最小实现服务端模型调用。**

```js
export async function generateContent(input, env, fetchImpl = fetch) {
  if (!env.DEEPSEEK_API_KEY) return { status: 'unavailable', error: '未配置模型密钥；仍可查看规则评分与审核流程。' };
  try {
    const response = await fetchImpl('https://api.deepseek.com/chat/completions', {
      method: 'POST',
      headers: { authorization: `Bearer ${env.DEEPSEEK_API_KEY}`, 'content-type': 'application/json' },
      body: JSON.stringify({ model: env.DEEPSEEK_MODEL ?? 'deepseek-v4-flash', messages: [], extra_body: { thinking: { type: 'disabled' } } })
    });
    if (!response.ok) return { status: 'unavailable', error: `模型暂不可用（HTTP ${response.status}）。` };
    return { status: 'ready', content: (await response.json()).choices?.[0]?.message?.content ?? '' };
  } catch {
    return { status: 'unavailable', error: '模型请求失败；请重试或继续审核现有候选。' };
  }
}
```

再将实际 prompt 限定为“仅根据提供来源生成英文候选；返回 JSON 字段 `angle`、`draft`、`cta`、`sourceCaveat`”；服务端必须校验字段再返回。

- [ ] **Step 4: 验证通过。**

Run: `npm test`  
Expected: 所有 API 失败路径清晰、不会泄露密钥。

## Task 5: 构建两条独立入口与统一审核池

**Files:**
- Create: `outputs/GlobalSignal/public/index.html`
- Create: `outputs/GlobalSignal/public/app.js`
- Create: `outputs/GlobalSignal/public/styles.css`
- Modify: `outputs/GlobalSignal/server.mjs`

**Interfaces:**
- Consumes: `/api/signals`、`/api/benchmarks`、`/api/review`、`/api/generate`。
- Produces: 三个清晰区域：热点发现、对标学习、审核池；所有候选拥有 `pending|accepted|rejected|rewrite` 状态。

- [ ] **Step 1: 写出静态页面路由的失败测试。**

```js
test('serves the workbench shell at the root path', async () => {
  const response = await request('/');
  assert.equal(response.status, 200);
  assert.match(await response.text(), /GlobalSignal/);
});
```

- [ ] **Step 2: 运行失败测试。**

Run: `node --test tests/server.test.mjs`  
Expected: root route 返回 404。

- [ ] **Step 3: 实现单页工作台。**

页面顶部显示数据状态与“实时刷新 / 加载最近真实缓存”状态；主区域使用两个入口按钮切换工作流。热点视图按评分展示证据、判断与英文候选；对标视图展示账号内相对高表现机制、不可照搬提示、差异化草稿和相似度警示；审核池提供采纳、驳回、需改写及原因输入。每一次审核后重新请求热点列表，以展示偏好更新后的顺序或解释变化。

- [ ] **Step 4: 验证通过。**

Run: `npm test`  
Expected: 静态页面与 API 测试全部通过。

Run: `npm start`  
Expected: 浏览器打开 `http://localhost:3000` 后，可分别走通热点和对标流程，并在审核池看到状态变化。

## Task 6: 完成可交付文档与现场验证

**Files:**
- Create: `outputs/GlobalSignal/README.md`
- Create: `outputs/GlobalSignal/docs/DEMO_SCRIPT.md`
- Create: `outputs/GlobalSignal/docs/INTERVIEW_QA.md`
- Modify: `outputs/GlobalSignal/docs/PRD.md`（仅当实现与设计存在经确认的差异时）

**Interfaces:**
- README 映射每条原题要求到实际入口、数据证据或测试。
- DEMO_SCRIPT 给出 180 秒时间轴、点击动作与备用话术。
- INTERVIEW_QA 回答模型分工、真实数据、缓存、反馈、相似度与局限。

- [ ] **Step 1: 写出 README 验收映射检查。**

```js
test('README names both independent workflows and the manual publishing boundary', async () => {
  const readme = await readFile(new URL('../README.md', import.meta.url), 'utf8');
  assert.match(readme, /热点发现/);
  assert.match(readme, /对标学习/);
  assert.match(readme, /不自动发布/);
});
```

- [ ] **Step 2: 运行失败测试。**

Run: `node --test tests/repository.test.mjs`  
Expected: `ENOENT`，因为 README 尚不存在。

- [ ] **Step 3: 写入交付材料并进行现场演练。**

README 写明本地启动、`.env` 配置、模型开关、数据快照生成方式、真实/示例数据边界和验收映射。讲稿按 0:00–0:30 痛点、0:30–1:25 热点工作流、1:25–2:15 对标工作流、2:15–2:40 审核反馈、2:40–3:00 局限与路线组织。至少完整走两次：一次正常模型状态、一次模型不可用或刷新失败的缓存降级状态。

- [ ] **Step 4: 最终验证。**

Run: `npm test`  
Expected: 全部测试通过。

Run: `npm start`，在浏览器完成两条流程和一次审核反馈。  
Expected: 每项真实数据可点开来源；两条流程独立可演示；审核影响下一轮结果；无 API Key 显示。

## 实施前的验收映射

| 笔试要求 | 实现任务 |
|---|---|
| 至少三类真实公开信息源、去重与排序 | Task 2、Task 3、Task 5 |
| 热点摘要、来源、内容角度、英文候选、待审核池 | Task 4、Task 5 |
| 3–5 个对标账号、高表现机制、不可照搬边界、差异化与相似度风险 | Task 3、Task 5 |
| 采纳/驳回影响后续推荐 | Task 2、Task 5 |
| 可本地运行、演示稳定、失败诚实降级 | Task 1、Task 4、Task 5、Task 6 |
| 3 分钟演示、产品判断、AI/人工边界、局限与路线 | Task 6 |

## 自检结论

- **PRD 覆盖：** 每条产品目标和 Demo 验收项均映射到至少一个任务；“不自动发布”“真实快照”“两条独立工作流”“反馈可观察变化”有明确实现与验证任务。
- **范围控制：** 未加入登录、X API、定时调度、部署、完整后台或长期增长归因。
- **待验证而非待决策项：** 具体公开站点、账号和帖文将在 Task 3 通过原始 URL、抓取时间和可访问性核验后确定；这不会改变已确认产品结构。
- **测试顺序：** 每个有行为的任务均先写失败测试，再做最小实现并运行通过。
