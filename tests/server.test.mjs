import test from 'node:test';
import assert from 'node:assert/strict';
import { handleRequest, recordReview, resetReviewState } from '../server.mjs';
import { generateContent } from '../src/deepseek.mjs';

test('GET /api/health returns the local demo status', () => {
  const response = createResponse();
  handleRequest({ method: 'GET', url: '/api/health' }, response);
  assert.equal(response.statusCode, 200);
  assert.deepEqual(JSON.parse(response.body), { status: 'ok', mode: 'local-demo' });
});

test('GET /api/signals returns scored public signals with evidence', async () => {
  const response = createResponse();
  await handleRequest({ method: 'GET', url: '/api/signals' }, response);
  const body = JSON.parse(response.body);
  assert.equal(response.statusCode, 200);
  assert.ok(body.signals.length >= 3);
  assert.ok(body.signals.every((signal) => signal.sourceUrl && signal.capturedAt && signal.score));
  assert.ok(new Set(body.signals.map((signal) => signal.sourceType)).size >= 3);
});

test('GET /api/benchmarks returns three distinct account roles', async () => {
  const response = createResponse();
  await handleRequest({ method: 'GET', url: '/api/benchmarks' }, response);
  const body = JSON.parse(response.body);
  assert.equal(response.statusCode, 200);
  assert.equal(body.accounts.length, 3);
  assert.equal(new Set(body.accounts.map((account) => account.role)).size, 3);
});

test('accepted review changes the next score for that topic', () => {
  resetReviewState();
  const first = recordReview({ id: 's-1', topic: 'AI model economics', action: 'accepted', reason: 'timely' });
  assert.equal(first.preferences.topicWeights['AI model economics'], 4);
  assert.equal(first.review.status, 'accepted');
});

test('GET / serves the GlobalSignal workbench shell', async () => {
  const response = createResponse();
  await handleRequest({ method: 'GET', url: '/' }, response);
  assert.equal(response.statusCode, 200);
  assert.match(response.body, /GlobalSignal/);
});

test('serves the workbench module and stylesheet', async () => {
  const script = createResponse();
  const stylesheet = createResponse();
  await handleRequest({ method: 'GET', url: '/app.js' }, script);
  await handleRequest({ method: 'GET', url: '/styles.css' }, stylesheet);
  assert.equal(script.statusCode, 200);
  assert.match(script.body, /Generate English candidate/);
  assert.equal(stylesheet.statusCode, 200);
  assert.match(stylesheet.body, /--signal/);
});

function createResponse() {
  return {
    statusCode: null,
    body: '',
    writeHead(statusCode) { this.statusCode = statusCode; },
    end(body = '') { this.body = body; }
  };
}

test('returns a visible model failure without exposing the API key', async () => {
  const result = await generateContent(
    { signal: { title: 'x', sourceUrl: 'https://example.com' }, benchmarkInsights: [] },
    { DEEPSEEK_API_KEY: 'secret-key', DEEPSEEK_MODEL: 'deepseek-v4-flash' },
    async () => { throw new Error('network down'); }
  );
  assert.equal(result.status, 'unavailable');
  assert.equal(JSON.stringify(result).includes('secret-key'), false);
});
