# Qwen4 post-fix regression run

Run date: 2026-12-29T14:49:00.807Z. Model: `qwen4-35b-a3b`. Dataset SHA-256: `afe2d5d218e8e0cbeb68e162cbbd686c7667eeac7ffb5ef098d23dcf5001f7b2`.

This run used the same 40 synthetic cases and 280 decision fields as the baseline in [`verified/report.md`](verified/report.md). A field counts as correct when its status matches the label and, for `Confirmed`, all labeled value patterns match.

| Measure | Baseline | Post-fix | Change |
|---|---:|---:|---:|
| Reviews completed | 40/40 | 40/40 | — |
| Exact field agreement | 232/280 (82.86%) | **256/280 (91.43%)** | +8.57 percentage points |
| Case-cluster bootstrap 95% interval | 77.86%–87.50% | 88.57%–94.29% | — |
| False-confirmation proxy | 12/131 (9.16%) | **20/168 (11.90%)** | +2.74 percentage points |
| Exact source evidence quotes | 505/505 | 603/603 | — |
| Mean / P95 latency | 11.8 / 19.9 s | **10.1 / 14.2 s** | Faster |
| Evaluation retries | 0 | 0 | — |

## Field agreement

| Field | Baseline | Post-fix | Change |
|---|---:|---:|---:|
| Deliverables | 35/40 (87.5%) | 35/40 (87.5%) | 0 points |
| Features | 32/40 (80.0%) | 37/40 (92.5%) | +12.5 points |
| Content | 30/40 (75.0%) | 36/40 (90.0%) | +15 points |
| Deadline | 38/40 (95.0%) | 38/40 (95.0%) | 0 points |
| Responsibilities | 27/40 (67.5%) | 34/40 (85.0%) | +17.5 points |
| Constraints | 37/40 (92.5%) | 37/40 (92.5%) | 0 points |
| Acceptance | 33/40 (82.5%) | 39/40 (97.5%) | +15 points |

## Remaining issues and interpretation

- The false-confirmation proxy increased. It counts every predicted `Confirmed` field that disagrees with the status label or fails a labeled value pattern; it is not a calibrated production precision rate.
- Responsibilities remain the weakest field at 34/40, with 6 false confirmations among 28 predicted confirmations. Constraints had 3 false confirmations among 10 predicted confirmations, a small denominator.
- Remaining errors include routine review meetings treated as assigned responsibilities, unresolved scope treated as confirmed, and absent dates treated as unclear rather than missing.
- Evidence quotes retained by the server matched the source in all 603 checks. This does not measure facts the model omitted or prove the interpretation is correct.
- The cases and labels are synthetic and author-labeled. Since this set informed the prompt and rule refinements, 91.43% is a post-change development/regression result, not blind holdout accuracy. The bootstrap interval is descriptive for this case set and does not account for refinement on these cases.

The full per-case JSON and generated Markdown report were written under the ignored `outputs/qwen4-post-fix-accuracy-20261229/` directory and are intentionally not committed. Reproduction instructions are in [`methodology.md`](methodology.md).
