// Per-user sliding window kept in memory. Good enough to blunt casual abuse, but each
// serverless instance has its own memory and instances restart, so limits are approximate.
// For strict limits use a shared store (Upstash Redis, Vercel KV) and set a spend cap
// in your LLM provider dashboard as the real cost backstop.
const WINDOW_MS = 10 * 60 * 1000;
const MAX_REQUESTS = 10;
const hits = new Map();

export function checkRateLimit(uid, now = Date.now()) {
  const recent = (hits.get(uid) || []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= MAX_REQUESTS) {
    hits.set(uid, recent);
    return { ok: false, retryAfter: Math.ceil((WINDOW_MS - (now - recent[0])) / 1000) };
  }
  recent.push(now);
  hits.set(uid, recent);
  if (hits.size > 5000) for (const [k, v] of hits) if (!v.some((t) => now - t < WINDOW_MS)) hits.delete(k);
  return { ok: true };
}
