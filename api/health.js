import { getHealth } from '../server/guardrails.js';

export default function handler(request, response) {
  response.setHeader('Cache-Control', 'no-store');
  return response.status(200).json(getHealth());
}
