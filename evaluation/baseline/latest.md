# Live AI evaluation

Generated 2026-12-23T10:30:49.881Z using qwen3.5-397b.

## Results

| Metric | Result |
|---|---|
| Successful reviews | 12/12 (100%) |
| Decision accuracy, successful reviews | 68/84 (80.95%) |
| End to end decision accuracy | 80.95% |
| Confirmed decision label mismatches | 10/34 (29.41%) |
| Unmatched confirmed points | 10/41 (24.39%) |
| Unsupported claim proxy | 26.67% |
| Exact evidence quotes after validation | 101/101 (100%) |
| Evidence coverage after validation | 92/92 (100%) |
| Labeled point coverage | 27/36 (75%) |
| Unclear or missing decisions | 50/84 (59.52%) |
| Reconciliation checks | 7/7 |
| Latency p50 / p95 / max | 90654 / 160986 / 160986 ms |
| Observed input / output / reasoning tokens | 19663 / 134114 / 110375 |
| Observed provider responses / recovery responses | 26 / 2 |

## Cases

| Case | Reviews | Decision checks | Confirmed label mismatches |
|---|---:|---:|---:|
| bakery | 1/1 | 5/7 | 2 |
| vague | 1/1 | 5/7 | 0 |
| finance | 2/2 | 10/14 | 3 |
| conflicting-dates | 1/1 | 7/7 | 0 |
| scope-change | 2/2 | 12/14 | 2 |
| multiple-replies | 3/3 | 18/21 | 1 |
| constraints | 1/1 | 7/7 | 0 |
| ownership | 1/1 | 4/7 | 2 |

## Interpretation and limits

- Synthetic manually labeled cases. Accuracy uses status plus all configured value patterns for Confirmed decisions.
- False confirmations include confirmed decisions with a wrong status or unmatched value.
- Unmatched confirmed points and decision mismatches are a conservative unsupported-claim proxy. Paraphrases can be flagged and incorrect claims can match patterns.
- Evidence metrics are measured on the returned, validated review after the exact quote gate.
- Latency is wall time per analysis, including failures and recovery. Percentiles use nearest rank.
- Provider call counts include responses with telemetry; transport failures may not emit telemetry.
- The dataset is small and synthetic. Results do not establish real-world accuracy or user task completion.
- Patterns are manually authored and can miss equivalent wording or accept an incorrect elaboration. Inspect mismatches in latest.json before treating the proxy as a semantic judgment.
- Point coverage uses category, status and text patterns. It is a rough measure of recall for labeled concepts.
- The source quote gate can remove unsupported output before scoring. These evidence figures do not measure raw model quote accuracy.

## Reproduce

Set ADAPTION_API_KEY in the server environment or local .env, then run npm run evaluate:ai. This makes billable provider calls. The runner overwrites latest.json and this report. Each scenario runs its messages in order with two scenarios in parallel.
