import { Redis } from '@upstash/redis';
import { waitUntil } from '@vercel/functions';
import { runAnalysis } from './guardrails.js';

const TTL_SECONDS = 86400;
const STALE_MS = 330000;
const memory = new Map();
let redis;
const isVercel = () => Boolean(process.env.VERCEL);
export function jobsAvailable() {
  return Boolean(process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN) || !isVercel();
}
function store() {
  if (process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN) {
    redis ||= Redis.fromEnv();
    return {
      create: async (id, job) => (await redis.set('briefready:job:' + id, job, { nx: true, ex: TTL_SECONDS })) === 'OK',
      get: (id) => redis.get('briefready:job:' + id),
      put: (id, job) => redis.set('briefready:job:' + id, job, { ex: TTL_SECONDS }),
    };
  }
  return {
    create: async (id, job) => { if (memory.has(id)) return false; memory.set(id, job); return true; },
    get: async (id) => {
      const job = memory.get(id);
      if (job && Date.now() - job.createdAt > TTL_SECONDS * 1000) { memory.delete(id); return null; }
      return job || null;
    },
    put: async (id, job) => { memory.set(id, job); },
  };
}
export function validJobId(id) {
  return typeof id === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id);
}
export async function getReviewJob(id) {
  if (!jobsAvailable() || !validJobId(id)) return null;
  const job = await store().get(id);
  if (job && ['queued', 'running'].includes(job.status) && Date.now() - job.updatedAt > STALE_MS) {
    return { ...job, status: 'failed', stage: 'interrupted', error: 'The review was interrupted. Start a new review to try again.' };
  }
  return job;
}
export async function startReviewJob(id, body, request) {
  if (!jobsAvailable()) return { status: 503, body: { error: 'Background reviews are not configured.' } };
  if (!validJobId(id) || typeof body?.request !== 'string' || !body.request.trim() || body.request.length > 12000) {
    return { status: 400, body: { error: 'Provide a valid review ID and a request of up to 12,000 characters.' } };
  }
  const db = store();
  const now = Date.now();
  const job = { id, status: 'queued', stage: 'queued', createdAt: now, updatedAt: now };
  if (!(await db.create(id, job))) return { status: 200, body: await getReviewJob(id) };
  const task = (async () => {
    const update = async (fields) => {
      Object.assign(job, fields, { updatedAt: Date.now() });
      await db.put(id, job);
    };
    try {
      await update({ status: 'running', stage: 'extract' });
      const result = await runAnalysis({ request: body.request }, request, {
        onProgress: async (stage) => { try { await update({ stage }); } catch {} },
      });
      if (result.status !== 200) {
        await update({ status: 'failed', stage: 'failed', error: result.body.error || 'The review could not be completed.' });
      } else {
        await update({ status: 'completed', stage: 'complete', result: result.body });
      }
    } catch {
      try { await update({ status: 'failed', stage: 'failed', error: 'The review could not be completed. Please try again.' }); } catch {}
    }
  })();
  if (isVercel()) waitUntil(task);
  else void task;
  return { status: 202, body: job };
}
