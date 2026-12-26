import { getReviewHealth as getHealth } from '../server/review-health.js';

export default function handler(request, response) {
  response.setHeader('Cache-Control', 'no-store');
  return response.status(200).json(getHealth());
}
