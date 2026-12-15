export default async function handler(req, res) {
  const key = process.env.LLM_API_KEY;
  const base = process.env.LLM_BASE_URL;
  const model = process.env.LLM_MODEL;
  if (!key || !base) {
    return res.status(200).json({ problem: 'LLM_API_KEY or LLM_BASE_URL is missing' });
  }
  try {
    const r = await fetch(`${base}/models`, {
      headers: { authorization: `Bearer ${key}` },
    });
    const text = await r.text();
    let data = null;
    try { data = JSON.parse(text); } catch {}
    const ids = (data?.data || data?.models || []).map((m) => m.id || m.name).slice(0, 50);
    return res.status(200).json({
      providerStatus: r.status,
      baseUrl: base,
      configuredModel: model,
      modelIsListed: ids.includes(model),
      modelIds: ids,
      providerError: r.ok ? undefined : text.slice(0, 300),
    });
  } catch (e) {
    return res.status(200).json({ problem: 'request failed', message: String(e.message) });
  }
}
