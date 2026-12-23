# AI evaluation

The synthetic project requests and client replies in [cases.json](cases.json) have manually authored expected decision statuses and value patterns. Unlisted fields are Missing. Point labels specify category, status and text patterns. Selected projects also have expected reconciled states or a pending change.

## Run

Set ADAPTION_API_KEY in the server environment or local .env, then run

    npm run evaluate:ai

This makes billable Adaption calls. Two scenarios run concurrently, with messages within each scenario processed in order. The application may make one recovery call per review. The runner adds no retries. The worst case for this dataset is 36 provider calls. Results overwrite results/latest.json and results/latest.md. A partial JSON checkpoint is written after each scenario. The command exits nonzero if any review fails.

## Reading the results

Decision accuracy compares all seven field statuses and checks the labeled value patterns for Confirmed fields. End to end accuracy also counts failed reviews as incorrect. False confirmations are returned Confirmed decisions that disagree with the labeled status or value patterns. The rate uses all returned Confirmed decisions as its denominator.

Confirmed points are compared with manually labeled categories and text patterns. Unmatched points plus false confirmed decisions form the unsupported claim proxy. These rules can flag valid paraphrases or miss unsupported elaboration. Inspect the saved review and source before drawing a semantic conclusion. Point coverage measures how many labeled concepts matched a returned point with the same category and status.

Evidence validity and coverage use the returned review after server validation. The exact quote gate can remove invalid quotes or downgrade items, so these numbers do not measure raw model evidence accuracy. A matching quote alone does not establish that the interpretation is correct.

Latency measures wall time for each review, including its verification pass and recovery. Percentiles use nearest rank and include failed reviews. Provider response telemetry records stage, status, token counts and attempt when available. Transport failures may not produce telemetry. The sample is small and synthetic. It does not measure user task completion or real-world accuracy.

The manual audit in baseline/manual-audit.json applies to the baseline run identified by its SHA-256 hash. Review current results separately after rerunning. See comparison.md for the saved comparison. The audit distinguishes missing detail, incorrect categorization and unsupported assertions.
