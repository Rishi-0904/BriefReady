import 'dotenv/config';
import fs from 'node:fs';
import { AsyncLocalStorage } from 'node:async_hooks';
import { performance } from 'node:perf_hooks';
import { analyzeRequest } from '../server/analysis.js';
import { DECISION_FIELDS } from '../server/contracts.js';

if (!process.env.ADAPTION_API_KEY?.trim()) throw new Error('Set ADAPTION_API_KEY.');
const original = JSON.parse(fs.readFileSync('evaluation/extended-results/latest.json','utf8'));
const cases = JSON.parse(fs.readFileSync('evaluation/extended-cases.json','utf8')).cases;
const dir = 'evaluation/extended-results';
const results = original.results.map(r=>({...r}));
const context = new AsyncLocalStorage();
const write = process.stdout.write.bind(process.stdout);
process.stdout.write = (chunk,...args) => {
  const s=String(chunk), prefix='BriefReady Adaption ';
  if (context.getStore() && s.startsWith(prefix)) {
    try { context.getStore().push(JSON.parse(s.slice(prefix.length))); } catch {}
    return true;
  }
  return write(chunk,...args);
};
const percent=(n,d)=>d ? +(100*n/d).toFixed(2) : null;
function save(complete) {
  const summary=original.models.map(model=>{
    const rows=results.filter(r=>r.model===model), ok=rows.filter(r=>r.ok);
    const checks=ok.flatMap(r=>r.checks), confirmed=checks.filter(c=>c.actual==='Confirmed');
    const times=rows.map(r=>r.elapsedMs).sort((a,b)=>a-b), calls=rows.flatMap(r=>r.telemetry);
    const quotes=ok.flatMap(r=>r.review.decisions.concat(r.review.points).flatMap(x=>x.evidence||[]).map(q=>({q,source:r.source})));
    const sum=k=>calls.reduce((n,c)=>n+(c[k]||0),0);
    const correct=checks.filter(c=>c.correct).length, falseConfirmations=confirmed.filter(c=>!c.correct).length;
    return {model,completed:ok.length,planned:cases.length,correct,checks:checks.length,
      accuracy:percent(correct,checks.length),endToEndAccuracy:percent(correct,cases.length*DECISION_FIELDS.length),
      confirmed:confirmed.length,falseConfirmations,falseConfirmationRate:percent(falseConfirmations,confirmed.length),
      exactQuotes:quotes.filter(x=>x.source.includes(x.q)).length,quotes:quotes.length,
      meanMs:Math.round(times.reduce((a,b)=>a+b,0)/rows.length),p95Ms:times[Math.ceil(times.length*.95)-1],
      providerResponses:calls.length,inputTokens:sum('inputTokens'),outputTokens:sum('outputTokens'),reasoningTokens:sum('reasoningTokens')};
  });
  const report={complete,generatedAt:new Date().toISOString(),cases:cases.length,decisionsPerModel:cases.length*DECISION_FIELDS.length,
    method:'Original run plus one retry of failed cases, with at most two concurrent reviews. Latency represents the final attempt per case.',summary,results};
  fs.writeFileSync(dir+'/comparison.json',JSON.stringify(report,null,2)+'\n');
  return report;
}
for (const model of original.models) {
  process.env.ADAPTION_MODEL=model;
  const failed=results.filter(r=>r.model===model&&!r.ok);
  let next=0;
  async function worker() {
    while(next<failed.length) {
      const old=failed[next++], c=cases.find(x=>x.id===old.id), start=performance.now(), telemetry=[];
      let row;
      try {
        const review=await context.run(telemetry,()=>analyzeRequest(c.text));
        if(review.mode!=='ai') throw new Error('Expected AI');
        const checks=DECISION_FIELDS.map(([key])=>{
          const gold=c.labels[key]||{status:'Missing'}, d=review.decisions.find(x=>x.key===key);
          const correct=d?.status===gold.status && (gold.status!=='Confirmed'||gold.patterns.every(p=>new RegExp(p,'iu').test(d.value||'')));
          return {key,expected:gold.status,actual:d?.status||'Missing',correct};
        });
        row={model,id:c.id,project:c.project,source:c.text,ok:true,elapsedMs:Math.round(performance.now()-start),telemetry,checks,review};
      } catch(e) {
        row={model,id:c.id,project:c.project,ok:false,elapsedMs:Math.round(performance.now()-start),telemetry,
          error:{name:e.name,code:e.code||null,status:e.status||null,stage:e.briefReadyStage||null,responseStatus:e.responseStatus||null}};
      }
      row.retried=true;
      results[results.indexOf(old)]=row;
      save(false);
      console.error(model+' '+c.id+' '+(row.ok?'completed':'failed'));
    }
  }
  await Promise.all([worker(),worker()]);
}
const report=save(true);
const lines=['# Extended model comparison','', 'Generated '+report.generatedAt+'. '+report.cases+' synthetic messages and '+report.decisionsPerModel+' labeled fields per model.','',
  '| Model | Completed | Correct / all | Agreement on completed | False confirmation proxy | Exact quotes | Mean / P95 |',
  '|---|---:|---:|---:|---:|---:|---:|',
  ...report.summary.map(r=>'| '+r.model+' | '+r.completed+'/'+r.planned+' | '+r.correct+'/'+report.decisionsPerModel+' ('+r.endToEndAccuracy+'%) | '+(r.accuracy===null?'N/A':r.accuracy+'%')+' | '+r.falseConfirmations+'/'+r.confirmed+' | '+r.exactQuotes+'/'+r.quotes+' | '+(r.meanMs/1000).toFixed(1)+' / '+(r.p95Ms/1000).toFixed(1)+' s |'),
  '', 'Original successful reviews were retained. Failed reviews were retried once with up to two concurrent reviews. Latency uses the final attempt, including recovery within the application. Failed fields count as incorrect in Correct / all.',
  '', 'Agreement requires matching status and all regex patterns for confirmed values. Unlisted fields are Missing. False confirmations are a proxy that also counts incomplete values and paraphrases. Exact quote validity is measured after the application quote filter.',
  '', 'Synthetic labels are not independently adjudicated. Results vary by run. No production model default was changed.',
  '', 'The JSON contains per-case results and token usage. The first run is preserved in latest.json. To repeat the first run use node scripts/benchmark-extended.js, then node scripts/benchmark-extended-retry.js. Both incur API charges.'];
fs.writeFileSync(dir+'/comparison.md',lines.join('\n')+'\n');
console.log(JSON.stringify(report.summary,null,2));
