export function validateSignal(signal) {
  if (!signal.sourceUrl || !signal.capturedAt) {
    throw new Error('signal requires sourceUrl and capturedAt');
  }
}

export function validateBenchmarkPost(post) {
  if (!post.url || !post.capturedAt || !post.metrics) {
    throw new Error('benchmark post requires url, capturedAt and metrics');
  }
}
