# Round 3 holdout methodology

## What is held out

`cases.json` contains 40 newly authored synthetic project requests. All seven BriefReady decision fields are scored for every case, including fields with no evidence, for 280 checks total. It covers explicit and unresolved contradictions, multi-message updates, deadlines and milestones, vague wording, asset owners, scope, constraints, acceptance tests, sparse requests and prompt-injection strings. It is separate from `evaluation/extended-cases.json`, the 17-case development/refinement set.

The cases and labels were fixed before the first successful Adaption call. The evaluation runner does not alter the prompt, model or labels based on results. The initial sandbox-denied attempt is preserved in the parent folder and is not a model result. The successful run records the case-file SHA-256 in `verified/latest.json`.

## Label and scoring rules

- Each case labels a decision as `Confirmed`, `Unclear`, or `Missing`. Omitted field labels mean `Missing`.
- Confirmed fields also include one or more regular-expression checks against the model’s short field value. Every pattern must match; those patterns are acceptance checks, not an exhaustive paraphrase grammar.
- A field is correct only if its status matches and, for `Confirmed`, all value patterns match.
- Failed reviews count as incorrect for all seven fields. The report also gives review completion separately.
- The false-confirmation proxy counts a predicted `Confirmed` field when its status or value check is wrong, divided by all predicted `Confirmed` fields.
- Evidence validity counts only quotes retained after the server’s exact-source evidence filter. It does not count unsupported facts the model omitted or prove that an interpretation is semantically right.
- The 95% interval resamples complete cases rather than treating the seven fields from each case as independent. It is a descriptive interval over these synthetic scenarios, not a population guarantee.
- The run uses Qwen4 35B, concurrency one, and at most one evaluation-harness retry for each failed review. The application’s bounded recovery inside a review remains enabled.

## Independence and limits

The original run in `verified/report.md` was a held-out **development evaluation**, not an independent human benchmark. One author wrote the scenarios and labels, and those labels were not blinded or adjudicated by a second person. The cases are synthetic rather than collected from client projects. Manually authored patterns may mark a reasonable paraphrase wrong, and ambiguity in the labels can affect field agreement.

After reviewing results from this set and refining the Qwen4 prompt and decision rules, the same 40 cases were run again. See [`post-fix-regression.md`](post-fix-regression.md). That score is a post-change development/regression result: the cases are no longer untouched by refinement and must not be presented as a blind holdout score. A new locked, independently authored and adjudicated set is needed to estimate performance on unseen requests. Neither run should be compared directly with the older 17-case development-set score.

## Reproduction

Run `npm run evaluate:round3:independent`. The default run directory is `evaluation/round3-independent/verified`. To make a fresh run without overwriting an earlier run, pass a new directory, for example:

```bash
npm run evaluate:round3:independent -- --run-dir evaluation/round3-independent/verified-rerun
```

The command makes billable Adaption calls. The JSON contains per-case labels, reviews, checks, evidence and token telemetry; the Markdown report contains aggregate, per-field, per-tag and status-confusion results.
