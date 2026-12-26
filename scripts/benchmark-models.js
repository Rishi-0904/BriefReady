import 'dotenv/config';
import fs from 'node:fs';
import { performance } from 'node:perf_hooks';
import { analyzeRequest } from '../server/analysis.js';
import { DECISION_FIELDS } from '../server/contracts.js';

if (!process.env.ADAPTION_API_KEY?.trim()) throw new Error('Adaption key required');
const cases = JSON.parse(fs.readFileSync('evaluation/cases.json', 'utf8')).cases
  .filter(c => ['bakery','vague','conflicting-dates','finance'].includes(c.id));
const models = ['qwen4-35b-a3b', 'glm-5.3-flash'];
const results = [];
for (const model of models) {
  process.env.ADAPTION_MODEL = model;
  for (const c of cases) {
    const m = c.messages[0], start = performance.now();
    try {
      const review = await analyzeRequest(m.text);
      if (review.mode !== 'ai') throw new Error('Expected AI');
      const checks = DECISION_FIELDS.map(([key]) => {
        const gold = m.labels[key] || { status: 'Missing' };
        const actual = review.decisions.find(d => d.key === key);
        const correct = actual?.status === gold.status && (gold.status !== 'Confirmed' ||
          gold.patterns.every(p => new RegExp(p, 'iu').test(actual.value || '')));
        return { key, correct, expected: gold.status, actual: actual?.status };
      });
      results.push({ model, case: c.id, elapsedMs: Math.round(performance.now()-start), checks, review });
    } catch (e) {
      results.push({ model, case: c.id, elapsedMs: Math.round(performance.now()-start), error: e.code || e.name });
    }
  }
}
const summary = models.map(model => {
  const rows = results.filter(r => r.model === model);
  const checks = rows.flatMap(r => r.checks || []);
  return { model, completed: rows.filter(r => r.checks).length, attempted: rows.length,
    correct: checks.filter(c => c.correct).length, checks: checks.length,
    meanMs: Math.round(rows.reduce((n,r) => n+r.elapsedMs,0)/rows.length) };
});
fs.writeFileSync('evaluation/model-comparison.json', JSON.stringify({ generatedAt: new Date().toISOString(), summary, results },null,2)+'\n');
console.log(JSON.stringify(summary,null,2));
