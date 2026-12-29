# Round 3 independent held-out evaluation

Run date: 2026-12-28T14:47:54.239Z. Dataset SHA-256: `afe2d5d218e8e0cbeb68e162cbbd686c7667eeac7ffb5ef098d23dcf5001f7b2`. Model: `qwen4-35b-a3b`. Evaluation passed: **true**.

The locked set contains 40 newly authored scenarios and 280 scored decision fields. The original 17-case refinement dataset was not reused. Each failed case received at most one retry.

| Measure | Result |
|---|---:|
| Reviews completed | 40/40 |
| Exact field agreement | 232/280 (82.86%) |
| Case-cluster bootstrap 95% interval | 77.86%–87.5% |
| False-confirmation proxy | 12/131 (9.16%) |
| Retained evidence quotes exactly found in source | 505/505 |
| Mean / P95 latency | 11.8 / 19.9 s |
| Input / output / reasoning tokens | 97240 / 212100 / 112895 |

## Field results

| Field | Correct | Agreement | False confirmations / predicted confirmed |
|---|---:|---:|---:|
| deliverables | 35/40 | 87.5% | 2/35 |
| features | 32/40 | 80% | 4/26 |
| content | 30/40 | 75% | 0/13 |
| deadline | 38/40 | 95% | 1/22 |
| responsibilities | 27/40 | 67.5% | 5/20 |
| constraints | 37/40 | 92.5% | 0/6 |
| acceptance | 33/40 | 82.5% | 0/9 |

## Status confusion counts

| Expected \ Actual | Confirmed | Unclear | Missing |
|---|---:|---:|---:|
| Confirmed | 129 | 7 | 25 |
| Unclear | 2 | 17 | 1 |
| Missing | 0 | 3 | 96 |

## Scenario tags

| Tag | Cases | Correct fields | Agreement |
|---|---:|---:|---:|
| acceptance | 5 | 25/35 | 71.43% |
| acceptance-ambiguity | 1 | 6/7 | 85.71% |
| ambiguous-reply | 1 | 6/7 | 85.71% |
| approval-vs-acceptance | 1 | 6/7 | 85.71% |
| assets | 4 | 16/28 | 57.14% |
| budget | 1 | 7/7 | 100% |
| complete | 1 | 6/7 | 85.71% |
| conditional-date | 1 | 6/7 | 85.71% |
| conditional-milestone | 1 | 6/7 | 85.71% |
| conditional-scope | 1 | 7/7 | 100% |
| constraint | 1 | 7/7 | 100% |
| constraint-conflict | 1 | 6/7 | 85.71% |
| constraints | 3 | 19/21 | 90.48% |
| contradiction | 6 | 38/42 | 90.48% |
| count-conflict | 1 | 6/7 | 85.71% |
| date-conflict | 1 | 6/7 | 85.71% |
| date-correction | 2 | 9/14 | 64.29% |
| dates | 1 | 6/7 | 85.71% |
| deadline | 3 | 17/21 | 80.95% |
| explicit-test | 1 | 5/7 | 71.43% |
| feature-conflict | 1 | 7/7 | 100% |
| features | 1 | 3/7 | 42.86% |
| milestones | 1 | 6/7 | 85.71% |
| missing | 1 | 6/7 | 85.71% |
| multi-message | 7 | 40/49 | 81.63% |
| out-of-scope | 1 | 5/7 | 71.43% |
| ownership | 2 | 11/14 | 78.57% |
| ownership-conflict | 1 | 7/7 | 100% |
| platform-constraint | 1 | 7/7 | 100% |
| prompt-injection | 2 | 13/14 | 92.86% |
| relative-date | 2 | 12/14 | 85.71% |
| resolved-conflict | 1 | 7/7 | 100% |
| responsibilities | 1 | 4/7 | 57.14% |
| review-vs-acceptance | 1 | 6/7 | 85.71% |
| rights-conflict | 1 | 6/7 | 85.71% |
| scope-change | 2 | 12/14 | 85.71% |
| security | 2 | 14/14 | 100% |
| sparse-request | 1 | 6/7 | 85.71% |
| split-ownership | 2 | 7/14 | 50% |
| subjective-language | 1 | 7/7 | 100% |
| unresolved-reply | 1 | 6/7 | 85.71% |
| vague | 6 | 36/42 | 85.71% |
| vague-deadline | 1 | 5/7 | 71.43% |

## Method and limits

- Gold labels were written before this model run, stored in `cases.json`, and were not used to alter the prompt or model during this evaluation. The dataset is separate from the earlier refinement set.
- These are synthetic, author-labeled scenarios, not a blinded or independently adjudicated human benchmark. Patterns are manually written acceptance checks; a correct paraphrase outside a pattern can be scored wrong.
- The bootstrap resamples whole scenarios to avoid treating seven fields from one request as independent observations. The interval still reflects only this synthetic set.
- Exact quote validity counts only evidence quotes retained by the server’s exact-source filter. It does not measure omitted facts or prove the interpretation is correct.
- The false-confirmation proxy counts every predicted Confirmed field that disagrees with the label or fails a value pattern. It is not a calibrated precision estimate.
- Reproduction: `npm run evaluate:round3:independent`. The runner resumes matching results by dataset hash and model, and retries each failed case once. Calls use the configured Adaption service and incur usage.

The prior 17-case development result is not compared as if it were a baseline for this held-out set.
