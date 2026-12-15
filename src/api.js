// Browser -> our serverless function. The browser never talks to the LLM provider.
export class ApiError extends Error {}

export async function generateQuestions(user, params) {
  if (!navigator.onLine) throw new ApiError('You are offline. Reconnect and try again.');
  const token = await user.getIdToken();
  let res;
  try {
    res = await fetch('/api/generate-questions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(params),
      signal: AbortSignal.timeout(35000),
    });
  } catch (e) {
    throw new ApiError(
      e.name === 'TimeoutError'
        ? 'Question generation timed out. Try fewer questions.'
        : 'Could not reach the server. Check your connection.'
    );
  }
  let data = null;
  try { data = await res.json(); } catch { /* non-JSON error page */ }
  if (!res.ok || !Array.isArray(data?.questions)) {
    throw new ApiError(data?.error || `Request failed (${res.status}). Try again.`);
  }
  return data.questions;
}
