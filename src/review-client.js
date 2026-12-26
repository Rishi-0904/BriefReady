const KEY = 'briefready.pending-review.v1';
export function loadPendingReview(storage = globalThis.localStorage) {
  try { return JSON.parse(storage?.getItem(KEY) || 'null'); } catch { return null; }
}
export function savePendingReview(job, storage = globalThis.localStorage) {
  try { storage?.setItem(KEY, JSON.stringify(job)); return Boolean(storage); } catch { return false; }
}
export function clearPendingReview(storage = globalThis.localStorage) {
  try { storage?.removeItem(KEY); } catch {}
}
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export async function resumeReviewJob(job, onStage = () => {}, fetcher = globalThis.fetch) {
  let failures = 0;
  let started = false;
  while (true) {
    let response;
    try {
      if (!started) {
        response = await fetcher('/api/review-jobs', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: job.id, request: job.text }),
        });
        started = response.ok;
      } else {
        response = await fetcher('/api/review-jobs?id=' + encodeURIComponent(job.id), { cache: 'no-store' });
        if (response.status === 404) { started = false; continue; }
      }
      if (!response.ok) {
        if (response.status === 400) {
          const data = await response.json();
          const error = new Error(data.error || 'The review could not be started.');
          error.terminal = true;
          throw error;
        }
        throw new Error('Review service is temporarily unavailable.');
      }
      const data = await response.json();
      failures = 0;
      onStage(data.stage);
      if (data.status === 'completed') return data.result;
      if (data.status === 'failed') {
        const error = new Error(data.error || 'The review could not be completed.');
        error.terminal = true;
        throw error;
      }
      await delay(1500);
    } catch (error) {
      if (error.terminal) throw error;
      if (++failures >= 6) throw new Error('Connection interrupted. Your review can be resumed from this browser.');
      await delay(Math.min(8000, 500 * 2 ** failures));
    }
  }
}
