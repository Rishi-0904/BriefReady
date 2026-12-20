import 'dotenv/config';
import { createServer } from 'node:http';
import { MAX_REQUEST_CHARS } from './analysis.js';
import { getHealth, runAnalysis } from './guardrails.js';

const port = Number.parseInt(process.env.BRIEFREADY_PORT || '8787', 10);

function send(response, status, body) {
  const payload = JSON.stringify(body);
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  response.end(payload);
}

async function readJson(request) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > MAX_REQUEST_CHARS * 4 + 1_024) {
      const error = new Error(`Keep the request under ${MAX_REQUEST_CHARS.toLocaleString()} characters.`);
      error.statusCode = 413;
      throw error;
    }
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    const error = new Error('Send a valid JSON request.');
    error.statusCode = 400;
    throw error;
  }
}

const server = createServer(async (request, response) => {
  if (request.method === 'GET' && request.url === '/api/health') {
    return send(response, 200, getHealth());
  }
  if (request.method !== 'POST' || request.url !== '/api/analyze') {
    return send(response, 404, { error: 'Route not found.' });
  }
  try {
    const body = await readJson(request);
    const result = await runAnalysis(body, request);
    return send(response, result.status, result.body);
  } catch (error) {
    return send(response, error.statusCode || 400, { error: error.message || 'Could not read the request.' });
  }
});

server.requestTimeout = 25_000;
server.headersTimeout = 10_000;
server.listen(port, '127.0.0.1', () => {
  process.stdout.write(`BriefReady API listening on http://127.0.0.1:${port}\n`);
});
