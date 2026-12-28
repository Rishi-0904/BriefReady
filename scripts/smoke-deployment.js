import { randomUUID } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import { createProject, reconcileReply } from '../src/project-state.js';
import { resumeReviewJob } from '../src/review-client.js';

const base = new URL(process.argv[2] || '');
if (base.protocol !== 'https:' || base.pathname !== '/') throw new Error('Pass the HTTPS deployment origin.');
const started = Date.now();
const initial = 'Build a 5-page website with a contact form. Launch deadline: 30 June 2027. The client will provide the copy.';
const reply = 'Correction: launch deadline is 15 July 2027. The site must use WordPress.';
let recoveredAfterDisconnect = false;
const fetcher = (path, options = {}) => fetch(new URL(path, base), { ...options, signal: AbortSignal.timeout(20000) });
const healthResponse = await fetcher('/api/health');
const health = await healthResponse.json();
if (!healthResponse.ok || health.mode !== 'ai' || !health.analysisEnabled || !health.reviewJobs) {
  throw new Error('The deployment does not report AI review jobs enabled.');
}
async function review(text) {
  const id = randomUUID();
  const started = await fetcher('/api/review-jobs', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id, request: text }),
  });
  if (![200, 202].includes(started.status)) throw new Error('The deployment did not accept the review job.');
  await started.json();
  // Simulate the browser dropping the first connection after the durable job is created.
  const result = await resumeReviewJob({ id, text }, () => {}, fetcher);
  recoveredAfterDisconnect = true;
  if (result.mode !== 'ai') throw new Error('Expected an AI review.');
  return result;
}
function exactEvidence(result, source) {
  return [...result.decisions, ...result.points].every((item) =>
    (item.evidence || []).every((quote) => source.includes(quote)));
}
const firstStarted = Date.now();
const first = await review(initial);
const initialMs = Date.now() - firstStarted;
const replyStarted = Date.now();
const second = await review(reply);
const replyMs = Date.now() - replyStarted;
const project = createProject('Synthetic deployment smoke test', initial, first);
const reconciled = reconcileReply(project, reply, second);
const checks = {
  reviewJobsEnabled: Boolean(health.reviewJobs),
  recoveredAfterDisconnect,
  initialExactEvidence: exactEvidence(first, initial),
  replyExactEvidence: exactEvidence(second, reply),
  originalRetained: reconciled.project.messages[0].text === initial,
  replyRetained: reconciled.project.messages[1].text === reply,
  deadlineConflictFlagged: reconciled.changes.some((change) => change.key === 'deadline' && change.status === 'pending'),
};
const report = { origin: base.origin, checkedAt: new Date().toISOString(), health, checks,
  initialMs, replyMs, totalMs: Date.now() - started, passed: Object.values(checks).every(Boolean) };
await writeFile('evaluation/deployment-smoke.json', JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify(report, null, 2));
if (!report.passed) process.exitCode = 1;
