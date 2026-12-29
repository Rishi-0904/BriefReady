# Hosted model comparison

Four synthetic initial requests, using the same decision labels. Baseline uses the saved previous run; candidate calls were live.

| Model | Correct decisions | Mean review time |
|---|---:|---:|
| qwen3.5-397b | 22/28 | 108.8 s |
| qwen4-35b-a3b | 24/28 | 7.9 s |
| glm-5.3-flash | 27/28 | 45.6 s |

The sample is small and runs occurred at different times. Model results can vary. Run the full dataset, including replies, before changing the production default. Candidate requests consume Adaption credits.
