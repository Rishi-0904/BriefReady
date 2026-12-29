# Round 3 implementation

## Requirement extraction

The Adaption Qwen4 review uses the existing extraction and verification passes. A conservative classification step checks explicit undecided dates, asset ownership, acceptance criteria and constraints. The server still validates response shape and source quotes. The verification pass may suggest questions for unresolved fields. Users can edit those questions and the resulting email.

## Resumable reviews

The browser saves a pending review reference before starting a job. It polls for progress and can retrieve the result after a connection interruption or page reload. Starting the same reference again reuses the existing job. Interrupted jobs that exceed the function lifetime are marked interrupted and must be started again manually.

Local development uses process memory unless a Redis store is configured. On Vercel, configure an Upstash Redis REST database and set UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN in the environment used by the deployment. Without them, the app continues to use the synchronous review endpoint. Review results expire from the job store after 24 hours. Browser project history remains local to that browser.

Vercel waitUntil runs the work within the function duration. It does not restart a terminated invocation. A completed result can be retrieved while retained in the store. The deployed Redis and Gmail integrations require accounts and have not been exercised against the owner's production services here.

## Client review

The connected Sheets dashboard can prepare an unpublished Google Form for a specific brief revision. The owner reviews and publishes it in Google Forms, then shares the client link. Scheduled sync records the first valid response against the original revision. Google manages responder access; the typed name is not independently verified. Downloadable reviews and manual recording remain available in the web app. A later revision requires a new review.

## Gmail automation

The Google Sheets dashboard in integrations/gmail links a project to a selected Gmail thread. A scheduled Apps Script trigger checks linked threads every five minutes, submits new replies to BriefReady review jobs, reconciles completed results and can create Gmail follow-up drafts. The dashboard displays source evidence, proposed changes, questions, revision comparisons and recorded decisions. The user reviews and sends drafts in Gmail.

The web app retains browser-local projects. On supported desktop browsers it can watch a locally synced Google Drive project file while the page is open. Sync is one way and pauses on conflicting local edits. Manual snapshot import remains available. Changes made in the browser do not sync back to the linked project. Google permissions, quotas and deployment availability affect operation. The script monitors only linked threads and never sends email.

The in-app Gmail project assistant is a separate, user-initiated option. It uses a Google web OAuth client and Gmail API access to search message metadata and snippets, then asks Adaption to sort up to 10 results against the active browser-local brief. The user opens a selected thread before full message content is loaded. Adaption can summarize it, assess deadline risk, check for contradictions, answer follow-up questions and suggest an editable reply. The user reviews a recipient and reply preview before Gmail sends. A thread can be imported through the existing reply reconciliation flow, with its Gmail message ID recorded to prevent a duplicate import. The optional five-minute search refresh runs only while the page is open. It does not run a server-side inbox watcher after the page closes.

Demo Mode is available through **Try sample inbox**. It uses a fictional Northstar Studio brief and sample email threads, but calls the same Adaption analysis and triage endpoints. It needs no Google OAuth client. Demo replies can be copied, while Gmail sending and project import are unavailable in that mode. This lets a reviewer exercise the AI experience without access to the reviewer's Gmail account.

Set `VITE_GOOGLE_CLIENT_ID` to a Google OAuth web client with the local and deployed JavaScript origins. Enable Gmail API access. The app requests `gmail.readonly` when connecting and requests the sensitive `gmail.send` scope only after the user chooses to send. The read scope is restricted. Public deployment may require Google OAuth verification and a security assessment for server-side restricted-data processing. The assistant sends only a selected thread and current brief context to Adaption when analysis is requested. Access tokens remain in page memory.

See integrations/gmail/README.md for setup and limits.

## Evaluation

Run npm run evaluate:round3 with the server-side Adaption key to evaluate Qwen4 on the 17 synthetic messages and 119 decision fields. This makes billable calls and overwrites evaluation/round3-final. If cases fail, npm run evaluate:round3 -- --retry retries only failed cases once, sequentially. The report records completion, field agreement, quote validity after filtering, latency and token usage. Labels have not been independently adjudicated. Results on this dataset are not a held-out accuracy estimate.

Official references

- https://vercel.com/docs/functions/functions-api-reference/vercel-functions-package
- https://upstash.com/docs/redis/sdks/ts/deployment
- https://developers.google.com/apps-script/reference/gmail/gmail-app
- https://developers.google.com/apps-script/reference/gmail/gmail-message

## Measured results

The final Qwen4 evaluation is in evaluation/round3-final/comparison.md and comparison.json. After one retry of the single failed case, 17/17 reviews completed and 104/119 fields agreed with the labels (87.39%). The earlier Qwen4 comparison reported 96/119 (80.67%). The false-confirmation proxy was 2/62 versus 7/66 previously. All 187 retained quotes matched their source after validation. Mean final-attempt latency was 10.8 seconds and P95 was 17.6 seconds.

These runs used the same synthetic cases that informed the refinements. The earlier run used different concurrency and retry conditions. The result is a development-set comparison, not a held-out estimate or a guarantee of future accuracy. One initial final-run case failed schema validation before its successful retry.

The connected Gmail and Forms workflows have local simulated integration tests. The new Google integration has not been verified against a live Google account in this workspace.

## Deployment smoke check

Run `node scripts/smoke-deployment.js https://YOUR-DEPLOYMENT` to check the deployed health endpoint, initial review and reply reconciliation with synthetic text. It starts each review as a durable job, simulates a dropped client connection and resumes the same job reference. This makes two billable AI reviews and writes `evaluation/deployment-smoke.json`. It does not test Google Forms or local file sync.

The recorded deployment check passed for review jobs enabled, recovery after disconnect, initial and reply evidence, source retention and the conflicting deadline. Hosted Forms and desktop file sync still require a live Google account and a supported browser test.

## Independent held-out evaluation

`evaluation/round3-independent/cases.json` is a separate set of 40 newly authored synthetic scenarios, scored across all seven decision fields (280 expected fields). It was created after the prompt refinement set was frozen and is not used by the refinement evaluation. Labels cover explicit and unresolved date conflicts, scope changes, vague timing, multiple messages, asset ownership, constraints, acceptance tests and prompt-injection text.

Run `npm run evaluate:round3:independent` with the configured Adaption key. The runner uses one model, concurrency one and at most one retry for each failed case. It writes a resumable JSON report and Markdown results, records a SHA-256 of the evaluated cases, reports per-field and scenario-tag agreement, a status confusion table, retained quote validity, latency and token usage, and computes a 2,000-replicate case-cluster bootstrap interval.

The recorded Qwen4 run completed 40/40 reviews. It agreed with 232/280 field labels (82.86%; case-cluster 95% interval 77.86–87.50%). The false-confirmation proxy was 12/131 confirmed predictions (9.16%). All 505 retained evidence quotes matched their source. Mean latency was 11.83 seconds and P95 was 19.86 seconds. Responsibility agreement was lowest at 27/40 (67.50%); field details and status confusion are in `evaluation/round3-independent/verified/report.md`.

This is a held-out synthetic evaluation, not an independently adjudicated human benchmark. The scenario labels are hand-authored, the value checks use manually written regular-expression patterns, and only 40 synthetic cases are represented. Results should not be described as production accuracy or compared directly to the earlier 17-case development set. Full scoring rules and caveats are in `evaluation/round3-independent/methodology.md`.
