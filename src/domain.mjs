const weights = {
  relevance: 30,
  freshness: 20,
  credibility: 20,
  impact: 15,
  differentiation: 15
};

export function scoreSignal(signal, preferences = { topicWeights: {} }) {
  const base = Object.entries(weights).reduce(
    (sum, [key, weight]) => sum + Number(signal[key] ?? 0) * weight,
    0
  );
  const uplift = preferences.topicWeights?.[signal.topic] ?? 0;
  const total = Math.max(0, Math.min(100, Math.round(base + uplift - Number(signal.risk ?? 0))));

  return {
    total,
    decision: total >= 70 ? 'follow' : total >= 50 ? 'review' : 'skip',
    factors: weights,
    riskFlags: Number(signal.risk ?? 0) > 0 ? ['risk'] : []
  };
}

export function applyFeedback(preferences = { topicWeights: {} }, feedback) {
  const delta = feedback.action === 'accepted' ? 4 : feedback.action === 'rejected' ? -4 : 0;
  const topicWeights = preferences.topicWeights ?? {};

  return {
    ...preferences,
    topicWeights: {
      ...topicWeights,
      [feedback.topic]: (topicWeights[feedback.topic] ?? 0) + delta
    }
  };
}
