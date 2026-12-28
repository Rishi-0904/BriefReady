import 'dotenv/config';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { AsyncLocalStorage } from 'node:async_hooks';
import { performance } from 'node:perf_hooks';
import { analyzeRequest } from '../server/analysis.js';
import { DECISION_FIELDS } from '../server/contracts.js';

if (!process.env.ADAPTION_API_KEY?.trim()) {
  throw new Error('Set ADAPTION_API_KEY to run the held-out evaluation.');
}

const datasetPath = process.env.ROUND3_HELDOUT_DATASET || 'evaluation/round3-independent/cases.json';
const runDirIndex = process.argv.indexOf('--run-dir');
const outDir = (runDirIndex >= 0 && process.argv[runDirIndex + 1]) ||
  process.env.ROUND3_HELDOUT_OUTPUT || 'evaluation/round3-independent/verified';
const model = process.env.ROUND3_HELDOUT_MODEL || process.env.ADAPTION_MODEL || 'qwen4-35b-a3b';
const concurrency = 1;
const datasetBytes = fs.readFileSync(datasetPath);
const datasetHash = crypto.createHash('sha256').update(datasetBytes).digest('hex');
const dataset = JSON.parse(datasetBytes.toString('utf8'));
const cases = dataset.cases;
const keys = DECISION_FIELDS.map(([key]) => key);
const validStatuses = new Set(['Confirmed', 'Unclear', 'Missing']);
const context = new AsyncLocalStorage();
const originalWrite = process.stdout.write.bind(process.stdout);
process.stdout.write = (chunk, ...args) => {
  const text = String(chunk);
  const prefix = 'BriefReady Adaption ';
  if (context.getStore() && text.startsWith(prefix)) {
    try { context.getStore().push(JSON.parse(text.slice(prefix.length))); } catch {}
    return true;
  }
  return originalWrite(chunk, ...args);
};

function validateDataset() {
  if (!Array.isArray(cases) || cases.length < 30) throw new Error('The held-out set must contain at least 30 cases.');
  const ids = new Set();
  for (const item of cases) {
    if (!item.id || ids.has(item.id)) throw new Error(`Missing or duplicate case id: ${item.id || '(empty)'}`);
    ids.add(item.id);
    if (typeof item.text !== 'string' || !item.text.trim()) throw new Error(`Empty request text in ${item.id}.`);
    if (!Array.isArray(item.tags) || item.tags.length === 0) throw new Error(`Missing scenario tags in ${item.id}.`);
    if (!item.labels || typeof item.labels !== 'object') throw new Error(`Missing label map in ${item.id}.`);
    for (const [key, gold] of Object.entries(item.labels)) {
      if (!keys.includes(key)) throw new Error(`Unknown decision field ${key} in ${item.id}.`);
      if (!validStatuses.has(gold.status)) throw new Error(`Invalid status for ${key} in ${item.id}.`);
      if (gold.status === 'Confirmed') {
        if (!Array.isArray(gold.patterns) || !gold.patterns.length) throw new Error(`Confirmed ${key} in ${item.id} needs value patterns.`);
        for (const pattern of gold.patterns) new RegExp(pattern, 'iu');
      }
    }
  }
}

function scoreCase(item, review) {
  return keys.map((key) => {
    const expected = item.labels[key] || { status: 'Missing' };
    const decision = review?.decisions?.find((entry) => entry.key === key);
    const actual = decision?.status || 'Missing';
    const valueMatches = expected.status !== 'Confirmed' ||
      expected.patterns.every((pattern) => new RegExp(pattern, 'iu').test(decision?.value || ''));
    return { key, expected: expected.status, actual, correct: actual === expected.status && valueMatches,
      valueMatches, actualValue: decision?.value || null };
  });
}

const rows = new Map();
if (fs.existsSync(`${outDir}/latest.json`)) {
  const previous = JSON.parse(fs.readFileSync(`${outDir}/latest.json`, 'utf8'));
  if (previous.datasetSha256 === datasetHash && previous.model === model) {
    for (const row of previous.results || []) rows.set(row.id, row);
  }
}
fs.mkdirSync(outDir, { recursive: true });

function percentile(values, fraction) {
  if (!values.length) return null;
  return values[Math.max(0, Math.ceil(values.length * fraction) - 1)];
}

function bootstrapInterval(finalRows) {
  const usable = finalRows.map((row) => row.checks.filter((check) => check.correct).length / keys.length);
  let state = Number.parseInt(datasetHash.slice(0, 8), 16) || 1;
  const random = () => { state = (1664525 * state + 1013904223) >>> 0; return state / 2 ** 32; };
  const samples = [];
  for (let iteration = 0; iteration < 2000; iteration += 1) {
    let sum = 0;
    for (let index = 0; index < usable.length; index += 1) sum += usable[Math.floor(random() * usable.length)];
    samples.push(sum / usable.length);
  }
  samples.sort((a, b) => a - b);
  return { method: 'Percentile bootstrap resampling whole cases; 2,000 replicates; deterministic seed from dataset SHA-256.',
    lower95: +(percentile(samples, 0.025) * 100).toFixed(2), upper95: +(percentile(samples, 0.975) * 100).toFixed(2) };
}

function summarize(finalRows) {
  const checks = finalRows.flatMap((row) => row.checks);
  const correct = checks.filter((check) => check.correct).length;
  const actualConfirmed = checks.filter((check) => check.actual === 'Confirmed');
  const falseConfirmations = actualConfirmed.filter((check) => !check.correct).length;
  const times = finalRows.map((row) => row.elapsedMs).sort((a, b) => a - b);
  const events = finalRows.flatMap((row) => row.telemetry || []);
  const tokenSum = (key) => events.reduce((sum, event) => sum + (event[key] || 0), 0);
  const quoteRecords = finalRows.filter((row) => row.ok).flatMap((row) =>
    row.review.decisions.concat(row.review.points).flatMap((entry) => (entry.evidence || []).map((quote) => ({ quote, source: row.source }))));
  const perField = Object.fromEntries(keys.map((key) => {
    const fieldChecks = checks.filter((check) => check.key === key);
    const confirmed = fieldChecks.filter((check) => check.actual === 'Confirmed');
    const wrongConfirmed = confirmed.filter((check) => !check.correct).length;
    return [key, { count: fieldChecks.length, correct: fieldChecks.filter((check) => check.correct).length,
      accuracy: +(100 * fieldChecks.filter((check) => check.correct).length / fieldChecks.length).toFixed(2),
      predictedConfirmed: confirmed.length, falseConfirmations: wrongConfirmed,
      falseConfirmationRate: confirmed.length ? +(100 * wrongConfirmed / confirmed.length).toFixed(2) : null }];
  }));
  const labels = ['Confirmed', 'Unclear', 'Missing'];
  const confusion = Object.fromEntries(labels.map((expected) => [expected,
    Object.fromEntries(labels.map((actual) => [actual, checks.filter((check) => check.expected === expected && check.actual === actual).length]))]));
  const tags = [...new Set(finalRows.flatMap((row) => row.tags))].sort();
  const byTag = Object.fromEntries(tags.map((tag) => {
    const tagged = finalRows.filter((row) => row.tags.includes(tag)).flatMap((row) => row.checks);
    return [tag, { cases: finalRows.filter((row) => row.tags.includes(tag)).length,
      fields: tagged.length, correct: tagged.filter((check) => check.correct).length,
      accuracy: tagged.length ? +(100 * tagged.filter((check) => check.correct).length / tagged.length).toFixed(2) : null }];
  }));
  const expectedCounts = Object.fromEntries(labels.map((label) => [label, checks.filter((check) => check.expected === label).length]));
  return {
    model, cases: finalRows.length, completed: finalRows.filter((row) => row.ok).length,
    failed: finalRows.filter((row) => !row.ok).length, fields: checks.length, correct,
    fieldAgreement: +(100 * correct / checks.length).toFixed(2),
    caseBootstrap95: bootstrapInterval(finalRows), expectedCounts,
    falseConfirmations, predictedConfirmed: actualConfirmed.length,
    falseConfirmationRate: actualConfirmed.length ? +(100 * falseConfirmations / actualConfirmed.length).toFixed(2) : null,
    exactRetainedQuotes: quoteRecords.filter(({ quote, source }) => source.includes(quote)).length,
    retainedQuotes: quoteRecords.length,
    perField, confusion, byTag,
    meanLatencyMs: times.length ? Math.round(times.reduce((a, b) => a + b, 0) / times.length) : null,
    p95LatencyMs: percentile(times, 0.95),
    providerResponses: events.length, inputTokens: tokenSum('inputTokens'),
    outputTokens: tokenSum('outputTokens'), reasoningTokens: tokenSum('reasoningTokens'),
    casesRetried: finalRows.filter((row) => row.attempts > 1).length,
  };
}

function persist(complete) {
  const ordered = cases.map((item) => rows.get(item.id)).filter(Boolean);
  const summary = ordered.length ? summarize(ordered) : null;
  const report = { complete, generatedAt: new Date().toISOString(), dataset: datasetPath,
    datasetSha256: datasetHash, model, concurrency, retryPolicy: 'At most one retry per failed case; no other test-harness retries.',
    labelPolicy: dataset.labelPolicy, evaluationPassed: Boolean(complete && summary?.completed === cases.length), summary, results: ordered };
  fs.writeFileSync(`${outDir}/latest.json`, `${JSON.stringify(report, null, 2)}\n`);
  return report;
}

async function runCase(item, attempt) {
  const startedAt = performance.now();
  const telemetry = [];
  try {
    const review = await context.run(telemetry, () => analyzeRequest(item.text));
    if (review.mode !== 'ai') throw new Error('Expected the configured Adaption AI mode.');
    return { id: item.id, project: item.project, tags: item.tags, source: item.text, ok: true,
      attempts: attempt, elapsedMs: Math.round(performance.now() - startedAt), telemetry,
      checks: scoreCase(item, review), review };
  } catch (error) {
    const failedChecks = keys.map((key) => ({
      key,
      expected: (item.labels[key] || { status: 'Missing' }).status,
      actual: 'Missing',
      correct: false,
      valueMatches: false,
      actualValue: null,
    }));
    return { id: item.id, project: item.project, tags: item.tags, source: item.text, ok: false,
      attempts: attempt, elapsedMs: Math.round(performance.now() - startedAt), telemetry,
      checks: failedChecks,
      error: { name: error.name, code: error.code || null, status: error.status || null,
        stage: error.briefReadyStage || null, responseStatus: error.responseStatus || null,
        causeCode: error.cause?.code || null,
        message: String(error.message || '').replace(/\b(?:sk-|gh[pousr]_)[A-Za-z0-9_-]{12,}\b/g, '[REDACTED]').slice(0, 240) } };
  }
}

validateDataset();
console.log(`Held-out evaluation: ${cases.length} cases × ${keys.length} fields, model ${model}, dataset SHA-256 ${datasetHash}`);
for (const item of cases) {
  const previous = rows.get(item.id);
  if (previous?.ok || previous?.attempts >= 2) continue;
  const attempt = (previous?.attempts || 0) + 1;
  const row = await runCase(item, attempt);
  rows.set(item.id, row);
  persist(false);
  console.log(`${model} ${item.id}: ${row.ok ? 'complete' : `failed (${row.error.code || row.error.name})`} attempt ${attempt}`);
}

for (const item of cases) {
  const previous = rows.get(item.id);
  if (previous?.ok || previous?.attempts >= 2) continue;
  const row = await runCase(item, 2);
  rows.set(item.id, row);
  persist(false);
  console.log(`${model} ${item.id}: ${row.ok ? 'recovered' : `failed again (${row.error.code || row.error.name})`}`);
}

const report = persist(true);
const s = report.summary;
const lines = [
  '# Round 3 independent held-out evaluation', '',
  `Run date: ${report.generatedAt}. Dataset SHA-256: \`${datasetHash}\`. Model: \`${model}\`. Evaluation passed: **${report.evaluationPassed}**.`,
  '', `The locked set contains ${cases.length} newly authored scenarios and ${cases.length * keys.length} scored decision fields. The original 17-case refinement dataset was not reused. Each failed case received at most one retry.`,
  '', '| Measure | Result |', '|---|---:|',
  `| Reviews completed | ${s.completed}/${s.cases} |`,
  `| Exact field agreement | ${s.correct}/${s.fields} (${s.fieldAgreement}%) |`,
  `| Case-cluster bootstrap 95% interval | ${s.caseBootstrap95.lower95}%–${s.caseBootstrap95.upper95}% |`,
  `| False-confirmation proxy | ${s.falseConfirmations}/${s.predictedConfirmed} (${s.falseConfirmationRate ?? 'N/A'}%) |`,
  `| Retained evidence quotes exactly found in source | ${s.exactRetainedQuotes}/${s.retainedQuotes} |`,
  `| Mean / P95 latency | ${(s.meanLatencyMs / 1000).toFixed(1)} / ${(s.p95LatencyMs / 1000).toFixed(1)} s |`,
  `| Input / output / reasoning tokens | ${s.inputTokens} / ${s.outputTokens} / ${s.reasoningTokens} |`,
  '', '## Field results', '', '| Field | Correct | Agreement | False confirmations / predicted confirmed |', '|---|---:|---:|---:|',
  ...keys.map((key) => { const field = s.perField[key]; return `| ${key} | ${field.correct}/${field.count} | ${field.accuracy}% | ${field.falseConfirmations}/${field.predictedConfirmed} |`; }),
  '', '## Status confusion counts', '', '| Expected \\ Actual | Confirmed | Unclear | Missing |', '|---|---:|---:|---:|',
  ...['Confirmed', 'Unclear', 'Missing'].map((expected) => `| ${expected} | ${s.confusion[expected].Confirmed} | ${s.confusion[expected].Unclear} | ${s.confusion[expected].Missing} |`),
  '', '## Scenario tags', '', '| Tag | Cases | Correct fields | Agreement |', '|---|---:|---:|---:|',
  ...Object.entries(s.byTag).map(([tag, result]) => `| ${tag} | ${result.cases} | ${result.correct}/${result.fields} | ${result.accuracy}% |`),
  '', '## Method and limits', '',
  '- Gold labels were written before this model run, stored in `cases.json`, and were not used to alter the prompt or model during this evaluation. The dataset is separate from the earlier refinement set.',
  '- These are synthetic, author-labeled scenarios, not a blinded or independently adjudicated human benchmark. Patterns are manually written acceptance checks; a correct paraphrase outside a pattern can be scored wrong.',
  '- The bootstrap resamples whole scenarios to avoid treating seven fields from one request as independent observations. The interval still reflects only this synthetic set.',
  '- Exact quote validity counts only evidence quotes retained by the server’s exact-source filter. It does not measure omitted facts or prove the interpretation is correct.',
  '- The false-confirmation proxy counts every predicted Confirmed field that disagrees with the label or fails a value pattern. It is not a calibrated precision estimate.',
  '- Reproduction: `npm run evaluate:round3:independent`. The runner resumes matching results by dataset hash and model, and retries each failed case once. Calls use the configured Adaption service and incur usage.',
  '', 'The prior 17-case development result is not compared as if it were a baseline for this held-out set.'
];
fs.writeFileSync(`${outDir}/report.md`, `${lines.join('\n')}\n`);
console.log(JSON.stringify(s, null, 2));
