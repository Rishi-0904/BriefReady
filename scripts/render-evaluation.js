import fs from 'node:fs';
const dir = new URL('../evaluation/results/', import.meta.url);
const report = JSON.parse(fs.readFileSync(new URL('latest.json', dir), 'utf8'));
const m = report.metrics;
const pct = (n) => n === null ? 'n/a' : n + '%';
const telemetry = report.cases.flatMap((c) => c.messages.flatMap((x) => x.telemetry));
const tokenSum = (key) => telemetry.reduce((n, p) => n + (p[key] ?? 0), 0);
const lines = [
  '# Live AI evaluation',
  '',
  'Generated ' + report.generatedAt + ' using ' + report.model + '.',
  '',
  '## Results',
  '',
  '| Metric | Result |',
  '|---|---|',
  '| Successful reviews | ' + m.successfulReviews + '/' + m.plannedMessages + ' (' + pct(m.successfulReviewRate) + ') |',
  '| Decision accuracy, successful reviews | ' + m.correctDecisions + '/' + m.decisionChecks + ' (' + pct(m.decisionAccuracy) + ') |',
  '| End to end decision accuracy | ' + pct(m.endToEndDecisionAccuracy) + ' |',
  '| Confirmed decision label mismatches | ' + m.falseConfirmations + '/' + m.confirmedDecisions + ' (' + pct(m.falseConfirmationRate) + ') |',
  '| Unmatched confirmed points | ' + m.unmatchedConfirmedPoints + '/' + m.confirmedPoints + ' (' + pct(m.unmatchedPointRate) + ') |',
  '| Unsupported claim proxy | ' + pct(m.unsupportedClaimProxy) + ' |',
  '| Exact evidence quotes after validation | ' + m.evidence.exactQuotes + '/' + m.evidence.quotes + ' (' + pct(m.exactQuoteRate) + ') |',
  '| Evidence coverage after validation | ' + m.evidence.itemsWithQuotes + '/' + m.evidence.requiredItems + ' (' + pct(m.evidenceCoverage) + ') |',
  '| Labeled point coverage | ' + m.pointConceptsMatched + '/' + m.pointConcepts + ' (' + pct(m.pointConceptCoverage) + ') |',
  '| Unclear or missing decisions | ' + m.abstentions + '/' + m.decisionChecks + ' (' + pct(m.abstentionRate) + ') |',
  '| Reconciliation checks | ' + m.reconciliationPassed + '/' + m.reconciliationChecks + ' |',
  '| Latency p50 / p95 / max | ' + m.latencyMs.p50 + ' / ' + m.latencyMs.p95 + ' / ' + m.latencyMs.max + ' ms |',
  '| Observed input / output / reasoning tokens | ' + tokenSum('inputTokens') + ' / ' + tokenSum('outputTokens') + ' / ' + tokenSum('reasoningTokens') + ' |',
  '| Observed provider responses / recovery responses | ' + m.providerCalls + ' / ' + m.recoveryCalls + ' |',
  '',
  '## Cases',
  '',
  '| Case | Reviews | Decision checks | Confirmed label mismatches |',
  '|---|---:|---:|---:|',
];
for (const c of report.cases) {
  const checks = c.messages.filter((x) => x.ok).flatMap((x) => x.score.checks);
  lines.push('| ' + c.id + ' | ' + c.messages.filter((x) => x.ok).length + '/' + c.messages.length + ' | ' +
    checks.filter((x) => x.correct).length + '/' + checks.length + ' | ' + checks.filter((x) => x.falseConfirmation).length + ' |');
}
lines.push('', '## Interpretation and limits', '', ...report.notes.map((n) => '- ' + n),
  '- The dataset is small and synthetic. Results do not establish real-world accuracy or user task completion.',
  '- Patterns are manually authored and can miss equivalent wording or accept an incorrect elaboration. Inspect mismatches in latest.json before treating the proxy as a semantic judgment.',
  '- Point coverage uses category, status and text patterns. It is a rough measure of recall for labeled concepts.',
  '- The source quote gate can remove unsupported output before scoring. These evidence figures do not measure raw model quote accuracy.',
  '', '## Reproduce', '', 'Set ADAPTION_API_KEY in the server environment or local .env, then run npm run evaluate:ai. This makes billable provider calls. The runner overwrites latest.json and this report. Each scenario runs its messages in order with two scenarios in parallel.', '');
fs.writeFileSync(new URL('latest.md', dir), lines.join('\n'));
