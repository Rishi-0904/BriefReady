import { getReviewJob, jobsAvailable, startReviewJob, validJobId } from './review-jobs.js';

export async function handleReviewJobs(request, body) {
  const url = new URL(request.url, 'http://localhost');
  if (!jobsAvailable()) return { status: 503, body: { error: 'Background reviews are not configured.' } };
  if (request.method === 'GET') {
    const id = url.searchParams.get('id');
    if (!validJobId(id)) return { status: 400, body: { error: 'Invalid review ID.' } };
    const job = await getReviewJob(id);
    return { status: job ? 200 : 404, body: job || { error: 'Review not found.' } };
  }
  if (request.method === 'POST') return startReviewJob(body?.id, body, request);
  return { status: 405, body: { error: 'Use GET or POST.' } };
}
