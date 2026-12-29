# Round 3 evaluation runs

- [`verified/report.md`](verified/report.md) is the valid Adaption run: 40 completed reviews and 280 scored fields.
- The parent-folder `report.md` and `latest.json` preserve the first sandbox attempt. Outbound access was denied before any provider response, so its 0/40 completion and 0/280 score are infrastructure failure values, not model accuracy. `verified/latest.json` is the successful run with provider token telemetry.
- `cases.json` is the held-out synthetic dataset. Read [`methodology.md`](methodology.md) for scoring and limitations.
