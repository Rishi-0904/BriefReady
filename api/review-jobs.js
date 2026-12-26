import { getReviewJob, jobsAvailable, startReviewJob, validJobId } from '../server/review-jobs.js';

export const maxDuration = 300;
export default async function handler(request, response) {
  response.setHeader('Cache-Control', 'no-store');
  try {
    if (!jobsAvailable()) return response.status(503).json({ error: 'Background reviews are not configured.' });
    if (request.method === 'GET') {
      if (!validJobId(request.query?.id)) return response.status(400).json({ error: 'Invalid review ID.' });
      const job = await getReviewJob(request.query.id);
      return response.status(job ? 200 : 404).json(job || { error: 'Review not found.' });
    }
    if (request.method === 'POST') {
      const result = await startReviewJob(request.body?.id, request.body, request);
      return response.status(result.status).json(result.body);
    }
    return response.status(405).json({ error: 'Use GET or POST.' });
  } catch {
    return response.status(503).json({ error: 'Review storage is temporarily unavailable.' });
  }
}
