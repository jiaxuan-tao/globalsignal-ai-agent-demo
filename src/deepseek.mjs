const endpoint = 'https://api.deepseek.com/chat/completions';

export async function generateContent(input, env, fetchImpl = fetch) {
  if (!env.DEEPSEEK_API_KEY) {
    return { status: 'unavailable', error: '未配置模型密钥；仍可查看规则评分与审核流程。' };
  }

  const payload = {
    model: env.DEEPSEEK_MODEL ?? 'deepseek-v4-flash',
    thinking: { type: 'disabled' },
    response_format: { type: 'json_object' },
    messages: [
      {
        role: 'system',
        content: 'You are a cautious social-content assistant. Use only supplied facts. Return JSON with angle, draft, cta, sourceCaveat. Do not provide investment advice.'
      },
      {
        role: 'user',
        content: JSON.stringify({
          signal: input.signal,
          benchmarkInsights: input.benchmarkInsights
        })
      }
    ]
  };

  try {
    const response = await fetchImpl(endpoint, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${env.DEEPSEEK_API_KEY}`,
        'content-type': 'application/json'
      },
      body: JSON.stringify(payload)
    });

    if (!response.ok) {
      return { status: 'unavailable', error: `模型暂不可用（HTTP ${response.status}）。` };
    }

    const body = await response.json();
    const raw = body.choices?.[0]?.message?.content;
    if (!raw) return { status: 'unavailable', error: '模型未返回可用内容；请重试或继续审核现有候选。' };

    const content = JSON.parse(raw);
    if (!content.angle || !content.draft || !content.cta || !content.sourceCaveat) {
      return { status: 'unavailable', error: '模型返回格式不完整；请重试或继续审核现有候选。' };
    }
    return { status: 'ready', content };
  } catch {
    return { status: 'unavailable', error: '模型请求失败；请重试或继续审核现有候选。' };
  }
}
