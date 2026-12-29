# Extended model comparison

Generated 2026-12-23T19:51:44.360Z. 17 synthetic messages and 119 labeled fields per model.

| Model | Completed | Correct / all | Agreement on completed | False confirmation proxy | Exact quotes | Mean / P95 |
|---|---:|---:|---:|---:|---:|---:|
| qwen3.5-397b | 17/17 | 95/119 (79.83%) | 79.83% | 13/73 | 201/201 | 116.1 / 183.8 s |
| qwen4-35b-a3b | 17/17 | 96/119 (80.67%) | 80.67% | 7/66 | 195/195 | 11.5 / 23.8 s |
| glm-5.3-flash | 17/17 | 95/119 (79.83%) | 79.83% | 8/66 | 186/186 | 52.8 / 92.0 s |
| gemma-4-26b-a4b-it | 4/17 | 25/119 (21.01%) | 89.29% | 1/16 | 41/41 | 11.0 / 20.4 s |
| deepseek-v4.1-flash-1017 | 17/17 | 99/119 (83.19%) | 83.19% | 8/70 | 191/191 | 50.9 / 84.4 s |

Original successful reviews were retained. Failed reviews were retried once with up to two concurrent reviews. Latency uses the final attempt, including recovery within the application. Failed fields count as incorrect in Correct / all.

Agreement requires matching status and all regex patterns for confirmed values. Unlisted fields are Missing. False confirmations are a proxy that also counts incomplete values and paraphrases. Exact quote validity is measured after the application quote filter.

Synthetic labels are not independently adjudicated. Results vary by run. No production model default was changed.

The JSON contains per-case results and token usage. The first run is preserved in latest.json. To repeat the first run use node scripts/benchmark-extended.js, then node scripts/benchmark-extended-retry.js. Both incur API charges.
