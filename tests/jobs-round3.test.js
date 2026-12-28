import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { startReviewJob, getReviewJob } from '../server/review-jobs.js';
import { resumeReviewJob } from '../src/review-client.js';

test('a completed job can be retrieved after reopening the browser', async () => {
  const job = { id: randomUUID(), text: 'Build a site.' };
  const result = await resumeReviewJob(job, () => {}, async () => ({
    ok: true, json: async () => ({ status: 'completed', stage: 'complete', result: { mode: 'ai' } }),
  }));
  assert.equal(result.mode, 'ai');
});

test('a dropped poll connection resumes the same review job', async () => {
  const job = { id: randomUUID(), text: 'Build a 5-page website.' };
  let polls = 0;
  const fetcher = async (path, options = {}) => {
    if (options.method === 'POST') return { ok: true, json: async () => ({ status: 'running', stage: 'extract' }) };
    polls += 1;
    if (polls === 1) throw new TypeError('connection closed');
    return { ok: true, json: async () => ({ status: 'completed', stage: 'complete', result: { mode: 'ai' } }) };
  };
  const result = await resumeReviewJob(job, () => {}, fetcher);
  assert.equal(result.mode, 'ai');
  assert.equal(polls, 2);
});

test('background jobs persist results and duplicate starts reuse the job', async () => {
  delete process.env.ADAPTION_API_KEY;
  delete process.env.VERCEL;
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;
  const id = randomUUID();
  const req = { headers: {}, socket: { remoteAddress: '127.0.0.1' } };
  const started = await startReviewJob(id, { request: 'Build a 5-page website.' }, req);
  assert.equal(started.status, 202);
  let job;
  for (let i = 0; i < 20; i++) {
    job = await getReviewJob(id);
    if (job.status === 'completed') break;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  assert.equal(job.status, 'completed');
  assert.equal(job.result.mode, 'local');
  const duplicate = await startReviewJob(id, { request: 'Build a 5-page website.' }, req);
  assert.equal(duplicate.status, 200);
  assert.equal(duplicate.body.id, id);
});
