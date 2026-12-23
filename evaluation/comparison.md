# Evaluation comparison

| Metric | Baseline | Current |
|---|---:|---:|
| Decision accuracy | 80.95% | 79.76% |
| Confirmed decision label mismatches | 29.41% | 24.24% |
| Unsupported claim proxy | 26.67% | 19.44% |
| Point coverage | 75% | 75% |
| Successful reviews | 12/12 | 12/12 |
| Reconciliation checks | 7/7 | 6/7 |
| Median latency | 90654 ms | 92142 ms |

The same 12 synthetic messages were evaluated. Model output varies between runs. Decision accuracy fell slightly and one reconciliation check failed. The unsupported-claim proxy improved, but pattern matching cannot establish semantic accuracy. The failed check was content confirmation in the multiple-replies scenario.

The manual audit in baseline applies to the baseline run only. The current run has not received a full manual semantic audit.
