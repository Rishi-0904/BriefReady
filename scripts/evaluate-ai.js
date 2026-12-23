import 'dotenv/config';
import fs from 'node:fs';
import { AsyncLocalStorage } from 'node:async_hooks';
import { performance } from 'node:perf_hooks';
import { analyzeRequest } from '../server/analysis.js';
import { DECISION_FIELDS } from '../server/contracts.js';
import { createProject, reconcileReply } from '../src/project-state.js';

if (!process.env.ADAPTION_API_KEY?.trim()) {
  throw new Error('Set ADAPTION_API_KEY in the server environment to run the live evaluation.');
}
const dataset = JSON.parse(fs.readFileSync(new URL('../evaluation/cases.json', import.meta.url), 'utf8'));
const outDir = new URL('../evaluation/results/', import.meta.url);
fs.mkdirSync(outDir, { recursive: true });
const context = new AsyncLocalStorage();
const originalWrite = process.stdout.write.bind(process.stdout);
process.stdout.write = (chunk, ...args) => {
  const text = String(chunk);
  const prefix = 'BriefReady Adaption ';
  if (context.getStore() && text.startsWith(prefix)) {
    try { context.getStore().push(JSON.parse(text.slice(prefix.length))); } catch { /* forward unexpected logs */ }
    return true;
  }
  return originalWrite(chunk, ...args);
};
const matches = (patterns, value) => (patterns || []).every((pattern) => new RegExp(pattern, 'iu').test(String(value || '')));
const expectedFor = (message, key) => message.labels[key] || { status: 'Missing' };
const ratio = (n, d) => d ? Number((100 * n / d).toFixed(2)) : null;
const percentile = (values, p) => {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.max(0, Math.ceil(p * sorted.length) - 1)];
};
function scoreMessage(message, review) {
  const decisions = new Map(review.decisions.map((d) => [d.key, d]));
  const checks = DECISION_FIELDS.map(([key]) => {
    const expected = expectedFor(message, key);
    const actual = decisions.get(key) || { status: 'Missing', value: null };
    const correct = actual.status === expected.status &&
      (actual.status !== 'Confirmed' || matches(expected.patterns, actual.value));
    return { key, expected: expected.status, actual: actual.status, correct,
      falseConfirmation: actual.status === 'Confirmed' && !correct };
  });
  const confirmedPoints = review.points.filter((p) => p.status === 'Confirmed').map((p) => ({
    category: p.category,
    supportedByLabel: message.points.some((gold) => gold.category === p.category &&
      gold.status === 'Confirmed' && matches(gold.patterns, p.title + ' ' + (p.value || ''))),
  }));
  const pointConcepts = message.points.map((gold) => review.points.some((p) =>
    p.category === gold.category && p.status === gold.status && matches(gold.patterns, p.title + ' ' + (p.value || ''))));
  const quotes = [...review.decisions, ...review.points].flatMap((item) => item.evidence || []);
  const evidenceRequired = [...review.decisions, ...review.points].filter((item) => item.status !== 'Missing');
  return {
    checks, confirmedPoints, pointConcepts,
    evidence: {
      quotes: quotes.length,
      exactQuotes: quotes.filter((quote) => message.text.includes(quote)).length,
      requiredItems: evidenceRequired.length,
      itemsWithQuotes: evidenceRequired.filter((item) => item.evidence?.length).length,
    },
  };
}
const results = dataset.cases.map((c) => ({ id: c.id, description: c.description, messages: [], reconciliation: null }));
function aggregate() {
  const messages = results.flatMap((c) => c.messages);
  const successful = messages.filter((m) => m.ok);
  const checks = successful.flatMap((m) => m.score.checks);
  const points = successful.flatMap((m) => m.score.confirmedPoints);
  const evidence = successful.reduce((a, m) => {
    for (const key of Object.keys(a)) a[key] += m.score.evidence[key];
    return a;
  }, { quotes: 0, exactQuotes: 0, requiredItems: 0, itemsWithQuotes: 0 });
  const pointConcepts = successful.flatMap((m) => m.score.pointConcepts);
  const confirmedDecisions = checks.filter((c) => c.actual === 'Confirmed');
  const falseConfirmations = checks.filter((c) => c.falseConfirmation).length;
  const unmatchedPoints = points.filter((p) => !p.supportedByLabel).length;
  const plannedMessages = dataset.cases.reduce((n, c) => n + c.messages.length, 0);
  const elapsed = messages.map((m) => m.elapsedMs);
  const passes = messages.flatMap((m) => m.telemetry);
  const reconciliationChecks = results.flatMap((c) => c.reconciliation?.checks || []);
  return {
    plannedMessages, attemptedMessages: messages.length, successfulReviews: successful.length,
    successfulReviewRate: ratio(successful.length, messages.length),
    decisionChecks: checks.length, correctDecisions: checks.filter((c) => c.correct).length,
    decisionAccuracy: ratio(checks.filter((c) => c.correct).length, checks.length),
    endToEndDecisionAccuracy: ratio(checks.filter((c) => c.correct).length, plannedMessages * DECISION_FIELDS.length),
    confirmedDecisions: confirmedDecisions.length, falseConfirmations,
    abstentions: checks.filter((c) => c.actual !== 'Confirmed').length,
    abstentionRate: ratio(checks.filter((c) => c.actual !== 'Confirmed').length, checks.length),
    pointConcepts: pointConcepts.length, pointConceptsMatched: pointConcepts.filter(Boolean).length,
    pointConceptCoverage: ratio(pointConcepts.filter(Boolean).length, pointConcepts.length),
    falseConfirmationRate: ratio(falseConfirmations, confirmedDecisions.length),
    confirmedPoints: points.length, unmatchedConfirmedPoints: unmatchedPoints,
    unmatchedPointRate: ratio(unmatchedPoints, points.length),
    unsupportedClaimProxy: ratio(falseConfirmations + unmatchedPoints, confirmedDecisions.length + points.length),
    evidence, exactQuoteRate: ratio(evidence.exactQuotes, evidence.quotes),
    evidenceCoverage: ratio(evidence.itemsWithQuotes, evidence.requiredItems),
    latencyMs: { p50: percentile(elapsed, 0.5), p95: percentile(elapsed, 0.95), max: elapsed.length ? Math.max(...elapsed) : null },
    providerCalls: passes.length,
    recoveryCalls: passes.filter((p) => p.attempt > 1).length,
    reconciliationChecks: reconciliationChecks.length,
    reconciliationPassed: reconciliationChecks.filter((c) => c.correct).length,
  };
}
function save(complete) {
  const report = {
    complete, generatedAt: new Date().toISOString(), model: process.env.ADAPTION_MODEL || 'qwen3.5-397b',
    datasetVersion: dataset.version, concurrency: 2,
    notes: [
      'Synthetic manually labeled cases. Accuracy uses status plus all configured value patterns for Confirmed decisions.',
      'False confirmations include confirmed decisions with a wrong status or unmatched value.',
      'Unmatched confirmed points and decision mismatches are a conservative unsupported-claim proxy. Paraphrases can be flagged and incorrect claims can match patterns.',
      'Evidence metrics are measured on the returned, validated review after the exact quote gate.',
      'Latency is wall time per analysis, including failures and recovery. Percentiles use nearest rank.',
      'Provider call counts include responses with telemetry; transport failures may not emit telemetry.',
    ], metrics: aggregate(), cases: results,
  };
  fs.writeFileSync(new URL('latest.json', outDir), JSON.stringify(report, null, 2) + '\n');
  return report;
}
async function runCase(index) {
  const c = dataset.cases[index];
  const result = results[index];
  let project = null;
  for (let i = 0; i < c.messages.length; i++) {
    const message = c.messages[i];
    const telemetry = [];
    const start = performance.now();
    try {
      const review = await context.run(telemetry, () => analyzeRequest(message.text));
      if (review.mode !== 'ai') throw new Error('Expected AI mode');
      const score = scoreMessage(message, review);
      result.messages.push({ index: i, ok: true, elapsedMs: Math.round(performance.now() - start), telemetry, score, review });
      if (i === 0) project = createProject(c.id, message.text, review);
      else if (project) project = reconcileReply(project, message.text, review).project;
    } catch (error) {
      result.messages.push({ index: i, ok: false, elapsedMs: Math.round(performance.now() - start),
        telemetry, error: { name: error.name, code: error.code || null, status: error.status || error.statusCode || null } });
      project = null;
    }
  }
  if (c.final || c.pending) {
    const checks = [];
    for (const [key, status] of Object.entries(c.final || {})) {
      const actual = project?.analysis.decisions.find((d) => d.key === key)?.status || null;
      checks.push({ key, expected: status, actual, correct: actual === status });
    }
    if (c.pending) {
      const correct = Boolean(project?.changes.some((change) => change.status === 'pending' && new RegExp(c.pending).test(change.type)));
      checks.push({ key: 'pendingChange', expected: c.pending, correct });
    }
    result.reconciliation = { completed: Boolean(project), checks };
  }
  save(false);
  console.error('Evaluated ' + c.id + ' (' + result.messages.filter((m) => m.ok).length + '/' + c.messages.length + ' reviews)');
}
let next = 0;
async function worker() {
  while (next < dataset.cases.length) {
    const index = next++;
    await runCase(index);
  }
}
await Promise.all([worker(), worker()]);
const report = save(true);
await import('./render-evaluation.js');
console.log(JSON.stringify(report.metrics, null, 2));
if (report.metrics.successfulReviews !== report.metrics.plannedMessages) process.exitCode = 1;
