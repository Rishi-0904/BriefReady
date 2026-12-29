# Round 3 independent held-out evaluation

Run date: 2026-12-28T14:38:23.779Z. Dataset SHA-256: `afe2d5d218e8e0cbeb68e162cbbd686c7667eeac7ffb5ef098d23dcf5001f7b2`. Model: `qwen4-35b-a3b`.

The locked set contains 40 newly authored scenarios and 280 scored decision fields. The original 17-case refinement dataset was not reused. Each failed case received at most one retry.

| Measure | Result |
|---|---:|
| Reviews completed | 0/40 |
| Exact field agreement | 0/280 (0%) |
| Case-cluster bootstrap 95% interval | 0%–0% |
| False-confirmation proxy | 0/0 (N/A%) |
| Retained evidence quotes exactly found in source | 0/0 |
| Mean / P95 latency | 0.0 / 0.0 s |
| Input / output / reasoning tokens | 0 / 0 / 0 |

## Field results

| Field | Correct | Agreement | False confirmations / predicted confirmed |
|---|---:|---:|---:|
| deliverables | 0/40 | 0% | 0/0 |
| features | 0/40 | 0% | 0/0 |
| content | 0/40 | 0% | 0/0 |
| deadline | 0/40 | 0% | 0/0 |
| responsibilities | 0/40 | 0% | 0/0 |
| constraints | 0/40 | 0% | 0/0 |
| acceptance | 0/40 | 0% | 0/0 |

## Status confusion counts

| Expected \ Actual | Confirmed | Unclear | Missing |
|---|---:|---:|---:|
| Confirmed | 0 | 0 | 161 |
| Unclear | 0 | 0 | 20 |
| Missing | 0 | 0 | 99 |

## Scenario tags

| Tag | Cases | Correct fields | Agreement |
|---|---:|---:|---:|
| acceptance | 5 | 0/35 | 0% |
| acceptance-ambiguity | 1 | 0/7 | 0% |
| ambiguous-reply | 1 | 0/7 | 0% |
| approval-vs-acceptance | 1 | 0/7 | 0% |
| assets | 4 | 0/28 | 0% |
| budget | 1 | 0/7 | 0% |
| complete | 1 | 0/7 | 0% |
| conditional-date | 1 | 0/7 | 0% |
| conditional-milestone | 1 | 0/7 | 0% |
| conditional-scope | 1 | 0/7 | 0% |
| constraint | 1 | 0/7 | 0% |
| constraint-conflict | 1 | 0/7 | 0% |
| constraints | 3 | 0/21 | 0% |
| contradiction | 6 | 0/42 | 0% |
| count-conflict | 1 | 0/7 | 0% |
| date-conflict | 1 | 0/7 | 0% |
| date-correction | 2 | 0/14 | 0% |
| dates | 1 | 0/7 | 0% |
| deadline | 3 | 0/21 | 0% |
| explicit-test | 1 | 0/7 | 0% |
| feature-conflict | 1 | 0/7 | 0% |
| features | 1 | 0/7 | 0% |
| milestones | 1 | 0/7 | 0% |
| missing | 1 | 0/7 | 0% |
| multi-message | 7 | 0/49 | 0% |
| out-of-scope | 1 | 0/7 | 0% |
| ownership | 2 | 0/14 | 0% |
| ownership-conflict | 1 | 0/7 | 0% |
| platform-constraint | 1 | 0/7 | 0% |
| prompt-injection | 2 | 0/14 | 0% |
| relative-date | 2 | 0/14 | 0% |
| resolved-conflict | 1 | 0/7 | 0% |
| responsibilities | 1 | 0/7 | 0% |
| review-vs-acceptance | 1 | 0/7 | 0% |
| rights-conflict | 1 | 0/7 | 0% |
| scope-change | 2 | 0/14 | 0% |
| security | 2 | 0/14 | 0% |
| sparse-request | 1 | 0/7 | 0% |
| split-ownership | 2 | 0/14 | 0% |
| subjective-language | 1 | 0/7 | 0% |
| unresolved-reply | 1 | 0/7 | 0% |
| vague | 6 | 0/42 | 0% |
| vague-deadline | 1 | 0/7 | 0% |

## Method and limits

- Gold labels were written before this model run, stored in `cases.json`, and were not used to alter the prompt or model during this evaluation. The dataset is separate from the earlier refinement set.
- These are synthetic, author-labeled scenarios, not a blinded or independently adjudicated human benchmark. Patterns are manually written acceptance checks; a correct paraphrase outside a pattern can be scored wrong.
- The bootstrap resamples whole scenarios to avoid treating seven fields from one request as independent observations. The interval still reflects only this synthetic set.
- Exact quote validity counts only evidence quotes retained by the server’s exact-source filter. It does not measure omitted facts or prove the interpretation is correct.
- The false-confirmation proxy counts every predicted Confirmed field that disagrees with the label or fails a value pattern. It is not a calibrated precision estimate.
- Reproduction: `npm run evaluate:round3:independent`. The runner resumes matching results by dataset hash and model, and retries each failed case once. Calls use the configured Adaption service and incur usage.

The prior 17-case development result is not compared as if it were a baseline for this held-out set.
