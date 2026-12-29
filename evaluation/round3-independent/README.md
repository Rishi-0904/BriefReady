# Round 3 evaluation runs

- [`verified/report.md`](verified/report.md) is the valid Adaption run: 40 completed reviews and 280 scored fields.
- [`post-fix-regression.md`](post-fix-regression.md) records the Qwen4 run after prompt and decision-rule refinements: 91.43% field agreement. Because results from these same cases informed refinement, this is a development/regression score, not a blind holdout score.
- The parent-folder `report.md` and `latest.json` preserve the first sandbox attempt. Outbound access was denied before any provider response, so its 0/40 completion and 0/280 score are infrastructure failure values, not model accuracy. `verified/latest.json` is the successful run with provider token telemetry.
- `cases.json` was held out for the original baseline run. It is now development data for the refined Qwen4 prompt. Read [`methodology.md`](methodology.md) for scoring and limitations.
