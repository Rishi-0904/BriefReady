# Extended model comparison

Generated 2026-12-24T07:24:28.054Z. 17 synthetic messages and 119 labeled fields per model.

| Model | Completed | Correct / all | Agreement on completed | False confirmation proxy | Exact quotes | Mean / P95 |
|---|---:|---:|---:|---:|---:|---:|
| qwen4-35b-a3b | 17/17 | 104/119 (87.39%) | 87.39% | 2/62 | 187/187 | 10.8 / 17.6 s |

Original successful reviews were retained. Failed reviews were retried once with one concurrent review. Latency uses the final attempt, including recovery within the application. Failed fields count as incorrect in Correct / all.

Agreement requires matching status and all regex patterns for confirmed values. Unlisted fields are Missing. False confirmations are a proxy that also counts incomplete values and paraphrases. Exact quote validity is measured after the application quote filter.

Synthetic labels are not independently adjudicated. Results vary by run. No production model default was changed.

The JSON contains per-case results and token usage. The first run is preserved in latest.json. To repeat the final evaluation use npm run evaluate:round3, then npm run evaluate:round3 -- --retry if needed. Both incur API charges.
