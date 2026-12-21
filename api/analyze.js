import { runAnalysis } from '../server/guardrails.js';

export const maxDuration = 300;

export default async function handler(request, response) {
  response.setHeader('Cache-Control', 'no-store');
  response.setHeader('X-Content-Type-Options', 'nosniff');
  if (request.method !== 'POST') return response.status(405).json({ error: 'Use POST for a review.' });
  const result = await runAnalysis(request.body, request);
  return response.status(result.status).json(result.body);
}
