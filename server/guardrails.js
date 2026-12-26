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

export function providerFailureMessage(error) {
  const status = Number(error?.status || error?.statusCode);
  if (error?.code === 'empty_output') return 'Adaption returned no text for this model. Check that ADAPTION_MODEL is a hosted model with Responses API support.';
  if (error?.code === 'model_refusal') return 'The configured Adaption model refused to review this request. Try a different hosted model.';
  if (error?.code === 'upstream_timeout' || error?.name?.toLowerCase().includes('timeout')) return 'Adaption did not respond before the review timed out. Try again shortly.';
  if (String(error?.code || '').startsWith('incomplete_')) return 'Adaption returned an incomplete response. Try again or choose a model with a higher output limit.';
  if (error?.name === 'SyntaxError' || error?.name === 'ZodError') {
    return 'Adaption returned a response that did not match the expected review format. Check the configured model and try again.';
  }
  if (status === 401 || status === 403) return 'Adaption rejected the server API key or its access. Check ADAPTION_API_KEY and its model access.';
  if (status === 404) return 'Adaption could not find the configured model or endpoint. Check ADAPTION_MODEL and ADAPTION_BASE_URL.';
  if (status === 429) return 'Adaption rejected the request because of a rate or credit limit. Check your Adaption account usage.';
  if (status === 400) return 'Adaption rejected the request. Check the model ID and whether that hosted model supports Responses API requests.';
  return 'The Adaption review request failed. Check the local server log for a sanitized status code, then verify the key, model ID and endpoint.';
}

function safeDiagnostic(value, fallback = 'none') {
  return String(value || fallback)
    .replace(/pt_live_[A-Za-z0-9_-]+/g, '[redacted]')
    .replace(/Bearer\s+\S+/gi, 'Bearer [redacted]')
    .replace(/[\r\n]+/g, ' ')
    .replace(/[^a-zA-Z0-9 _.:\/?()-]/g, '')
    .slice(0, 120);
}

export async function runAnalysis(body, request, options = {}) {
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
    const result = await analyzeRequest(body?.request, options);
    return { status: 200, body: result };
  } catch (error) {
    const status = error.statusCode || 502;
    if (status >= 500) {
      const cause = error?.cause?.cause || error?.cause;
      const responseStatus = safeDiagnostic(error?.responseStatus);
      const code = safeDiagnostic(error?.code);
      const causeName = safeDiagnostic(cause?.name);
      const causeCode = safeDiagnostic(cause?.code);
      const message = error?.name === 'Error' ? safeDiagnostic(error?.message) : 'withheld';
      const stage = safeDiagnostic(error?.briefReadyStage);
      const elapsedMs = Number(error?.briefReadyElapsedMs) || 'none';
      const httpStatus = Number(error?.status || error?.httpStatus) || 'none';
      process.stderr.write(`BriefReady analysis failed: stage=${stage} elapsedMs=${elapsedMs} name=${safeDiagnostic(error?.name, 'Error')} httpStatus=${httpStatus} completion=${responseStatus} code=${code} cause=${causeName} causeCode=${causeCode} message=${message}\n`);
    }
    return {
      status,
      body: { error: status < 500 ? error.message : providerFailureMessage(error) },
    };
  } finally {
    inFlight -= 1;
  }
}
