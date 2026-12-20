import { MAX_REQUEST_CHARS, analyzeRequest } from './analysis.js';

const REQUESTS_PER_WINDOW = 8;
const WINDOW_MS = 10 * 60 * 1000;
const MAX_CONCURRENT = 4;
const MAX_DAILY = Number.parseInt(process.env.BRIEFREADY_MAX_REQUESTS_PER_DAY || '250', 10);
const buckets = new Map();
let inFlight = 0;
let dailyCount = 0;
let dailyDate = new Date().toISOString().slice(0, 10);

function isDisabled() {
  return process.env.BRIEFREADY_DISABLED?.toLowerCase() === 'true';
}

function getClientIp(request) {
  const forwarded = request.headers?.['x-forwarded-for'];
  const value = Array.isArray(forwarded) ? forwarded[0] : forwarded?.split(',')[0];
  return (value || request.socket?.remoteAddress || 'unknown').trim().slice(0, 80);
}

function consumeRate(ip, now = Date.now()) {
  const current = (buckets.get(ip) || []).filter((time) => now - time < WINDOW_MS);
  if (current.length >= REQUESTS_PER_WINDOW) {
    buckets.set(ip, current);
    return false;
  }
  current.push(now);
  buckets.set(ip, current);
  if (buckets.size > 5_000) {
    for (const [key, times] of buckets) {
      if (!times.length || now - times[times.length - 1] >= WINDOW_MS) buckets.delete(key);
    }
  }
  return true;
}

export function getHealth() {
  return {
    mode: process.env.ADAPTION_API_KEY?.trim() ? 'ai' : 'local',
    analysisEnabled: !isDisabled(),
    maxRequestChars: MAX_REQUEST_CHARS,
  };
}

export async function runAnalysis(body, request) {
  if (isDisabled()) return { status: 503, body: { error: 'BriefReady reviews are temporarily paused.' } };
  const ip = getClientIp(request);
  if (!consumeRate(ip)) return { status: 429, body: { error: 'Too many requests. Please wait a few minutes and try again.' } };
  if (process.env.ADAPTION_API_KEY?.trim()) {
    const today = new Date().toISOString().slice(0, 10);
    if (today !== dailyDate) {
      dailyDate = today;
      dailyCount = 0;
    }
    if (dailyCount >= (Number.isFinite(MAX_DAILY) ? MAX_DAILY : 250)) {
      return { status: 429, body: { error: 'Today’s review limit has been reached. Try again tomorrow.' } };
    }
    dailyCount += 1;
  }
  if (inFlight >= MAX_CONCURRENT) return { status: 503, body: { error: 'The review queue is full. Please try again shortly.' } };
  inFlight += 1;
  try {
    const result = await analyzeRequest(body?.request);
    return { status: 200, body: result };
  } catch (error) {
    const status = error.statusCode || 502;
    return {
      status,
      body: { error: status < 500 ? error.message : 'The review could not be completed. Check the server configuration and try again.' },
    };
  } finally {
    inFlight -= 1;
  }
}
