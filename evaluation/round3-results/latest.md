# Extended model benchmark

Generated 2026-12-24T07:11:23.234Z. 17 synthetic messages, 119 labeled decision fields per model.

| Model | Completed | Correct fields | Agreement | False confirmation proxy | Mean | P95 |
|---|---:|---:|---:|---:|---:|---:|
| qwen4-35b-a3b | 10/17 | 60/70 | 85.71% | 3/39 | 6.3 s | 15.3 s |

Agreement compares status and all value patterns for Confirmed fields. Unlisted fields are Missing. False confirmations are confirmed fields with a mismatched label or value pattern. This proxy also counts omissions and paraphrases. Evidence validity is measured after the server quote gate. Latency includes failures and recovery. The JSON contains per-case reviews, telemetry and token totals.

These are synthetic labels, not independent human adjudication. Some labels and patterns may be ambiguous. Model availability and output vary. No production default was changed.

Reproduce with node scripts/benchmark-extended.js. This makes billable Adaption calls and overwrites latest results.
