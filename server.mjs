import http from 'node:http';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { applyFeedback, scoreSignal } from './src/domain.mjs';
import { generateContent } from './src/deepseek.mjs';

const rootDir = fileURLToPath(new URL('.', import.meta.url));
let reviewState = { topicWeights: {}, reviews: [] };
const runtimeEnv = loadEnv();

export function createServer() {
  return http.createServer(handleRequest);
}

export async function handleRequest(request, response) {
  if (request.method === 'GET' && request.url === '/api/health') {
    response.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
    response.end(JSON.stringify({ status: 'ok', mode: 'local-demo' }));
    return;
  }

  if (request.method === 'GET' && request.url === '/api/signals') {
    const signals = JSON.parse(readFileSync(new URL('./data/signals.json', import.meta.url), 'utf8'))
      .map((signal) => ({ ...signal, score: scoreSignal(signal, reviewState) }))
      .sort((a, b) => b.score.total - a.score.total);
    response.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
    response.end(JSON.stringify({ dataMode: 'cached-public-snapshot', capturedAt: signals[0]?.capturedAt, signals }));
    return;
  }

  if (request.method === 'GET' && request.url === '/api/review') {
    response.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
    response.end(JSON.stringify(reviewState));
    return;
  }

  if (request.method === 'POST' && request.url === '/api/review') {
    const input = await readJson(request);
    const result = recordReview(input);
    response.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
    response.end(JSON.stringify(result));
    return;
  }

  if (request.method === 'POST' && request.url === '/api/generate') {
    const input = await readJson(request);
    const result = await generateContent(input, runtimeEnv);
    response.writeHead(result.status === 'ready' ? 200 : 503, { 'content-type': 'application/json; charset=utf-8' });
    response.end(JSON.stringify(result));
    return;
  }

  if (request.method === 'GET' && request.url === '/api/benchmarks') {
    const accounts = JSON.parse(readFileSync(new URL('./data/benchmarks.json', import.meta.url), 'utf8'));
    response.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
    response.end(JSON.stringify({ dataMode: 'cached-public-snapshot', accounts }));
    return;
  }

  if (request.method === 'GET' && request.url === '/') {
    response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    response.end(readFileSync(new URL('./public/index.html', import.meta.url), 'utf8'));
    return;
  }

  if (request.method === 'GET' && ['/app.js', '/styles.css'].includes(request.url)) {
    const isCss = request.url.endsWith('.css');
    response.writeHead(200, { 'content-type': isCss ? 'text/css; charset=utf-8' : 'text/javascript; charset=utf-8' });
    response.end(readFileSync(new URL(`./public${request.url}`, import.meta.url), 'utf8'));
    return;
  }

  response.writeHead(404, { 'content-type': 'application/json; charset=utf-8' });
  response.end(JSON.stringify({ error: 'Not found' }));
}

export function recordReview({ id, topic, action, reason = '' }) {
  if (!id || !topic || !['accepted', 'rejected', 'rewrite'].includes(action)) throw new Error('invalid review');
  reviewState = applyFeedback(reviewState, { topic, action });
  const review = { id, topic, status: action, reason, recordedAt: new Date().toISOString() };
  reviewState.reviews = [...reviewState.reviews, review];
  return { review, preferences: reviewState };
}

export function resetReviewState() { reviewState = { topicWeights: {}, reviews: [] }; }

async function readJson(request) {
  if (typeof request.on !== 'function') return request.body ?? {};
  let raw = '';
  for await (const chunk of request) raw += chunk;
  return raw ? JSON.parse(raw) : {};
}

function loadEnv() {
  try {
    return Object.fromEntries(readFileSync(new URL('./.env', import.meta.url), 'utf8')
      .split(/\r?\n/)
      .filter((line) => line.includes('=') && !line.startsWith('#'))
      .map((line) => { const index = line.indexOf('='); return [line.slice(0, index), line.slice(index + 1)]; }));
  } catch { return {}; }
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  createServer().listen(3000, () => {
    console.log('GlobalSignal: http://localhost:3000');
  });
}
