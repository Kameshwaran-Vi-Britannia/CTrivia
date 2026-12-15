import { verifyIdToken } from './_lib/auth.js';
import { checkRateLimit } from './_lib/rateLimit.js';
import { buildPrompt, parseInput, parseQuestions, SYSTEM_PROMPT } from './_lib/questions.js';

const fail = (res, status, error, code) => res.status(status).json({ error, code });

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return fail(res, 405, 'Method not allowed.', 'method'); }

  // 1. Authenticate: verify the Firebase ID token before doing anything expensive.
  const m = /^Bearer (.+)$/.exec(req.headers.authorization || '');
  if (!m) return fail(res, 401, 'Sign in to generate questions.', 'auth');
  let uid;
  try { uid = await verifyIdToken(m[1]); }
  catch { return fail(res, 401, 'Your session expired. Sign in again.', 'auth'); }

  // 2. Rate limit per user.
  const rl = checkRateLimit(uid);
  if (!rl.ok) {
    res.setHeader('Retry-After', String(rl.retryAfter));
    return fail(res, 429, `Too many games. Try again in ${Math.ceil(rl.retryAfter / 60)} minute(s).`, 'rate');
  }

  // 3. Validate input.
  const input = parseInput(req.body);
  if (input.error) return fail(res, 400, input.error, 'input');

  const key = process.env.LLM_API_KEY;
  const base = (process.env.LLM_BASE_URL || '').replace(/\/+$/, '');
  const model = process.env.LLM_MODEL;
  if (!key || !base || !model) { console.error('LLM_API_KEY, LLM_BASE_URL or LLM_MODEL is not set'); return fail(res, 500, 'Server is not configured.', 'config'); }

  // 4. Call the provider with a timeout. Never log the key or full provider responses.
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 25000);
  try {
    const r = await fetch(`${base}/chat/completions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model,
        max_tokens: 3000,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: buildPrompt(input) },
        ],
      }),
      signal: ctrl.signal,
    });
    if (!r.ok) {
      const detail = (await r.text().catch(() => '')).slice(0, 300);
      console.error('LLM provider status', r.status, detail);
      return fail(res, r.status === 429 ? 503 : 502, 'The question generator is busy or unavailable. Try again shortly.', 'provider');
    }
    const data = await r.json();
    const raw = data?.choices?.[0]?.message?.content;
    try {
      return res.status(200).json({ questions: parseQuestions(raw, input.count) });
    } catch (e) {
      console.error('Invalid model output:', e.message);
      return fail(res, 502, 'The generator returned an invalid response. Try again.', 'invalid');
    }
  } catch (e) {
    if (e.name === 'AbortError') return fail(res, 504, 'Question generation timed out. Try fewer questions.', 'timeout');
    console.error('Provider request failed:', e.name);
    return fail(res, 502, 'Could not reach the question generator.', 'provider');
  } finally {
    clearTimeout(timer);
  }
}
