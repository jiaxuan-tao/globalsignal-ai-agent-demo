import test from 'node:test';
import assert from 'node:assert/strict';
import { validateBenchmarkPost, validateSignal } from '../src/repository.mjs';

test('rejects a signal without a source URL or capture time', () => {
  assert.throws(() => validateSignal({ id: 'missing-evidence' }), /sourceUrl.*capturedAt/);
});

test('accepts a benchmark post with public evidence metadata', () => {
  assert.doesNotThrow(() => validateBenchmarkPost({
    url: 'https://x.com/example/status/1',
    capturedAt: '2026-08-17T09:00:00+08:00',
    metrics: { likes: 1, replies: 0, reposts: 0 }
  }));
});
