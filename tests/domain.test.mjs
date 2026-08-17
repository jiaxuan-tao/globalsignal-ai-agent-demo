import test from 'node:test';
import assert from 'node:assert/strict';
import { applyFeedback, scoreSignal } from '../src/domain.mjs';

const signal = {
  id: 's-1',
  topic: 'AI research release',
  relevance: 0.9,
  freshness: 0.8,
  credibility: 1,
  impact: 0.7,
  differentiation: 0.8,
  risk: 0
};

test('scores an evidence-backed signal as worth following', () => {
  const result = scoreSignal(signal, { topicWeights: {} });
  assert.equal(result.total, 86);
  assert.equal(result.decision, 'follow');
});

test('accepted feedback raises the next score for the same topic', () => {
  const before = scoreSignal(signal, { topicWeights: {} }).total;
  const preferences = applyFeedback(
    { topicWeights: {} },
    { topic: signal.topic, action: 'accepted' }
  );
  const after = scoreSignal(signal, preferences).total;
  assert.ok(after > before);
});
