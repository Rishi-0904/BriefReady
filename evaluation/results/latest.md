# Live AI evaluation

Generated 2026-12-23T11:12:23.530Z using qwen3.5-397b.

## Results

| Metric | Result |
|---|---|
| Successful reviews | 12/12 (100%) |
| Decision accuracy, successful reviews | 67/84 (79.76%) |
| End to end decision accuracy | 79.76% |
| Confirmed decision label mismatches | 8/33 (24.24%) |
| Unmatched confirmed points | 6/39 (15.38%) |
| Unsupported claim proxy | 19.44% |
| Exact evidence quotes after validation | 104/104 (100%) |
| Evidence coverage after validation | 90/90 (100%) |
| Labeled point coverage | 27/36 (75%) |
| Unclear or missing decisions | 51/84 (60.71%) |
| Reconciliation checks | 6/7 |
| Latency p50 / p95 / max | 92142 / 167117 / 167117 ms |
| Observed input / output / reasoning tokens | 21536 / 136171 / 113094 |
| Observed provider responses / recovery responses | 26 / 2 |

## Cases

| Case | Reviews | Decision checks | Confirmed label mismatches |
|---|---:|---:|---:|
| bakery | 1/1 | 6/7 | 0 |
| vague | 1/1 | 5/7 | 0 |
| finance | 2/2 | 11/14 | 2 |
| conflicting-dates | 1/1 | 6/7 | 1 |
| scope-change | 2/2 | 13/14 | 1 |
| multiple-replies | 3/3 | 16/21 | 2 |
| constraints | 1/1 | 6/7 | 1 |
| ownership | 1/1 | 4/7 | 1 |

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
