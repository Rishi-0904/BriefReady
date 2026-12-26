import 'dotenv/config';
import fs from 'node:fs';
import { AsyncLocalStorage } from 'node:async_hooks';
import { performance } from 'node:perf_hooks';
import { analyzeRequest } from '../server/analysis.js';
import { DECISION_FIELDS } from '../server/contracts.js';

if (!process.env.ADAPTION_API_KEY?.trim()) throw new Error('Set ADAPTION_API_KEY to run the live benchmark.');
const cases = JSON.parse(fs.readFileSync('evaluation/extended-cases.json', 'utf8')).cases;
const models = process.env.BENCHMARK_MODELS?.split(',').map(x=>x.trim()).filter(Boolean) || ['qwen3.5-397b','qwen4-35b-a3b','glm-5.3-flash','gemma-4-26b-a4b-it','deepseek-v4.1-flash-1017'];
const concurrency = Math.max(1, Math.min(3, Number.parseInt(process.env.BENCHMARK_CONCURRENCY || '3', 10) || 1));
const dir = process.env.BENCHMARK_DIR || 'evaluation/extended-results';
fs.mkdirSync(dir, { recursive: true });
const context = new AsyncLocalStorage();
const write = process.stdout.write.bind(process.stdout);
process.stdout.write = (chunk, ...args) => {
  const s = String(chunk), prefix = 'BriefReady Adaption ';
  if (context.getStore() && s.startsWith(prefix)) {
    try { context.getStore().push(JSON.parse(s.slice(prefix.length))); } catch {}
    return true;
  }
  return write(chunk, ...args);
};
const results = [];
const percent = (n,d) => d ? +(100*n/d).toFixed(2) : null;
function summarize() {
  return models.map(model => {
    const rows = results.filter(r => r.model === model);
    const ok = rows.filter(r => r.ok);
    const checks = ok.flatMap(r => r.checks);
    const confirmed = checks.filter(c => c.actual === 'Confirmed');
    const times = rows.map(r => r.elapsedMs).sort((a,b)=>a-b);
    const calls = rows.flatMap(r => r.telemetry);
    const sum = k => calls.reduce((n,c)=>n+(c[k] || 0),0);
    const quotes = ok.flatMap(r => r.review.decisions.concat(r.review.points).flatMap(x=>x.evidence || []).map(q=>({q,source:r.source})));
    return { model, attempted:rows.length, completed:ok.length, planned:cases.length,
      correct:checks.filter(c=>c.correct).length, checks:checks.length,
      accuracy:percent(checks.filter(c=>c.correct).length,checks.length),
      endToEndAccuracy:percent(checks.filter(c=>c.correct).length,cases.length*DECISION_FIELDS.length),
      confirmed:confirmed.length, falseConfirmations:confirmed.filter(c=>!c.correct).length,
      falseConfirmationRate:percent(confirmed.filter(c=>!c.correct).length,confirmed.length),
      exactQuotes:quotes.filter(x=>x.source.includes(x.q)).length, quotes:quotes.length,
      meanMs:rows.length ? Math.round(times.reduce((a,b)=>a+b,0)/rows.length) : null,
      p95Ms:times.length ? times[Math.ceil(times.length*.95)-1] : null,
      providerResponses:calls.length, inputTokens:sum('inputTokens'), outputTokens:sum('outputTokens'), reasoningTokens:sum('reasoningTokens') };
  });
}
function save(complete) {
  const report = { complete, generatedAt:new Date().toISOString(), models, cases:cases.length,
    decisionsPerModel:cases.length*DECISION_FIELDS.length, concurrency, summary:summarize(), results };
  fs.writeFileSync(dir+'/latest.json',JSON.stringify(report,null,2)+'\n');
  return report;
}
for (const model of models) {
  process.env.ADAPTION_MODEL = model;
  let next = 0;
  async function worker() {
    while (next < cases.length) {
      const c = cases[next++], start = performance.now(), telemetry = [];
      try {
        const review = await context.run(telemetry,()=>analyzeRequest(c.text));
        if (review.mode !== 'ai') throw new Error('Expected AI');
        const checks = DECISION_FIELDS.map(([key]) => {
          const gold = c.labels[key] || {status:'Missing'};
          const d = review.decisions.find(x=>x.key===key);
          const correct = d?.status===gold.status && (gold.status!=='Confirmed' ||
            gold.patterns.every(p=>new RegExp(p,'iu').test(d.value || '')));
          return {key, expected:gold.status, actual:d?.status || 'Missing', correct};
        });
        results.push({model,id:c.id,project:c.project,source:c.text,ok:true,elapsedMs:Math.round(performance.now()-start),telemetry,checks,review});
      } catch(e) {
        results.push({model,id:c.id,project:c.project,ok:false,elapsedMs:Math.round(performance.now()-start),telemetry,error:{ name:e.name, code:e.code || null, status:e.status || null, stage:e.briefReadyStage || null }});
      }
      save(false);
      console.error(model+' '+c.id+' complete');
    }
  }
  await Promise.all(Array.from({length:concurrency},()=>worker()));
}
const report = save(true);
const lines = ['# Extended model benchmark','',
  'Generated '+report.generatedAt+'. '+report.cases+' synthetic messages, '+report.decisionsPerModel+' labeled decision fields per model.',
  '', '| Model | Completed | Correct fields | Agreement | False confirmation proxy | Mean | P95 |',
  '|---|---:|---:|---:|---:|---:|---:|',
  ...report.summary.map(r=>'| '+r.model+' | '+r.completed+'/'+r.planned+' | '+r.correct+'/'+r.checks+' | '+r.accuracy+'% | '+r.falseConfirmations+'/'+r.confirmed+' | '+(r.meanMs/1000).toFixed(1)+' s | '+(r.p95Ms/1000).toFixed(1)+' s |'),
  '', 'Agreement compares status and all value patterns for Confirmed fields. Unlisted fields are Missing. False confirmations are confirmed fields with a mismatched label or value pattern. This proxy also counts omissions and paraphrases. Evidence validity is measured after the server quote gate. Latency includes failures and recovery. The JSON contains per-case reviews, telemetry and token totals.',
  '', 'These are synthetic labels, not independent human adjudication. Some labels and patterns may be ambiguous. Model availability and output vary. No production default was changed.',
  '', 'Reproduce with node scripts/benchmark-extended.js. This makes billable Adaption calls and overwrites latest results.'];
fs.writeFileSync(dir+'/latest.md',lines.join('\n')+'\n');
console.log(JSON.stringify(report.summary,null,2));
