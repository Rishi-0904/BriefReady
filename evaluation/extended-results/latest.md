# Extended model benchmark

Generated 2026-12-23T19:24:08.336Z. 17 synthetic messages, 119 labeled decision fields per model.

| Model | Completed | Correct fields | Agreement | False confirmation proxy | Mean | P95 |
|---|---:|---:|---:|---:|---:|---:|
| qwen3.5-397b | 17/17 | 95/119 | 79.83% | 13/73 | 116.1 s | 183.8 s |
| qwen4-35b-a3b | 12/17 | 68/84 | 80.95% | 7/53 | 7.9 s | 23.3 s |
| glm-5.3-flash | 0/17 | 0/0 | null% | 0/0 | 0.4 s | 1.8 s |
| gemma-4-26b-a4b-it | 0/17 | 0/0 | null% | 0/0 | 0.3 s | 0.4 s |
| deepseek-v4.1-flash-1017 | 0/17 | 0/0 | null% | 0/0 | 0.3 s | 0.3 s |

Agreement compares status and all value patterns for Confirmed fields. Unlisted fields are Missing. False confirmations are confirmed fields with a mismatched label or value pattern. This proxy also counts omissions and paraphrases. Evidence validity is measured after the server quote gate. Latency includes failures and recovery. The JSON contains per-case reviews, telemetry and token totals.

These are synthetic labels, not independent human adjudication. Some labels and patterns may be ambiguous. Model availability and output vary. No production default was changed.

Reproduce with node scripts/benchmark-extended.js. This makes billable Adaption calls and overwrites latest results.
