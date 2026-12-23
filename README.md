# BriefReady

BriefReady turns an informal client conversation into an evidence-linked, editable project brief. It separates Confirmed, Unclear and Missing decisions, preserves each source message, and leaves scope decisions and client communication with the user.

## Product plan

### Problem and users

Freelancers and small delivery teams often receive requests in chat or email without enough detail to estimate or deliver safely. The first version is for a freelancer or small team member who needs to identify stated scope, open decisions and useful follow-up questions. The client is a secondary user who benefits from short, neutral questions.

The supplied brief uses secondary survey findings as evidence of the problem and calls out that primary interviews have not yet been done. Before judging impact, the team should interview about five target users and run a small walkthrough study. Treat that as planned validation, not completed research.

### Product workflow

1. Name a project and paste the initial client request.
2. Review extracted requirements against exact phrases in the source.
3. See confirmed details, unclear wording, missing decisions and readiness blockers separately.
4. Paste later client replies into the same project; each message remains a separate source.
5. Reconcile the new review field by field, with stable requirement IDs and source-message evidence.
6. Review proposed modifications, removals and contradictions. Accept, keep the previous value or ask the client.
7. Edit the brief and checklist, then draft a concise or detailed clarification email for manual review.

### MVP scope

- Browser-local projects, source-message history and review revisions. No accounts, cloud sync or auto-send.
- Each client response is analyzed on its own and reconciled against the saved review. Earlier messages and evidence remain intact.
- Stable requirement IDs link decisions and evidence to source-message IDs. New details, unchanged values, explicit corrections, removals and conflicts appear in change history.
- Different confirmed values stay unresolved until the user accepts the proposal, keeps the prior value or asks the client.
- Extract deliverables, features, constraints, dates, responsibilities, content and acceptance criteria.
- Keep exact source quotes for every Confirmed or Unclear item, including which project message supplied each quote. A missing decision has no fabricated quote.
- Build brief fields only from Confirmed details. Every unresolved field starts as `To be confirmed`.
- Keep source messages beside the review and highlight cited phrases when selected.
- Generate prioritized questions and editable email drafts from unresolved decisions. Copy or open the draft in an email app; the app does not send it.
- Calculate readiness from fixed field weights and expose unresolved counts and critical blockers.
- Let users edit and copy the brief, checklist, questions and email draft.
- Use a server-side, two-pass Adaption Labs Responses API review when an Adaption API key is configured. With no key, use a clearly identified conservative local heuristic review.

### Architecture and design decisions

- **React + Vite:** responsive single-page project workspace. Project data stays in browser `localStorage`; there is no account, server database or cloud sync.
- **Node HTTP API:** keeps provider credentials off the browser, enforces input limits and throttling, and can run locally. `api/` exposes the same analysis service as Vercel serverless functions.
- **Adaption Labs Responses API:** the OpenAI JavaScript SDK is pointed at Adaption’s Responses-compatible endpoint. Two bounded passes use no tools, request `store: false`, and return JSON under a server-defined contract.
- **Zod evidence gate:** validates response shape and exact source quote matches. Invalid evidence cannot remain Confirmed. Obvious API tokens, private-key blocks and credential assignments are masked before model submission. The user still reviews meaning before copying.
- **Project reconciliation:** every request or reply goes through the existing analysis endpoint separately. A deterministic state layer merges results by stable decision ID, retains message-level evidence, identifies changed values and records human decisions.
- **Readiness:** a deterministic weighted calculation counts Confirmed, Unclear and Missing decisions. Unresolved critical fields and scope proposals block the “Ready to plan” state.
- **Client communication:** questions are generated from open decision fields. Email subject/body templates are editable and never transmitted by BriefReady.
- **Local persistence:** browser storage keeps project metadata, messages, reviews, evidence references, checklist state and revision history. Storage is not encrypted by BriefReady, backed up or synced.

```mermaid
flowchart LR
  Browser[React workspace] -->|request or reply| API[Node API]
  API -->|two-pass extraction and verification| Model[Adaption Responses API]
  Model -->|structured review| Gate[Zod schema and exact-quote gate]
  Gate -->|review plus evidence| Browser
  Browser -->|project, messages, revisions| Local[(Browser localStorage)]
  Browser -->|field-by-field reconciliation| State[Project state and change ledger]
  State -->|readiness, questions, draft| Browser
```

### Visual design

- **Direction:** quiet, precise and source-led. The page uses a near-black `#0f1012` ground, flat graphite surfaces, thin outline borders and a pale blue `#b4d3ff` accent reserved for primary actions and evidence cues.
- **Type:** Host Grotesk Variable for display headings and Instrument Sans Variable for reading text and controls. Both are bundled through Fontsource so the page does not rely on a remote font request.
- **Opening:** split hero copy and a framed, clearly illustrative review preview. The live request composer follows immediately, so the main action is available without scrolling far.
- **Page sequence:** request composer, project workspace and conversation history, evidence review, readiness, brief/checklist, questions and communication, followed by the existing product explanation and FAQs.
- **Truthful proof:** no fictional customer quotes, partner logos or invented plan prices. The design uses real request formats and product behavior as its visual proof.
- **Responsive behavior:** desktop uses shared 1200px content edges and paired reading columns; at tablet and phone widths the hero, evidence views, output editor and navigation reflow into a readable single-column order.
- **Controls:** visible keyboard focus, explicit labels, editable text areas, native expandable FAQ controls, custom accessible checklist states, reduced-motion handling and matching dark browser surfaces.

### Responsible design and known limits

The UI discloses whether analysis is local or sent to Adaption. Do not paste secrets or sensitive personal information. Project history is saved in browser `localStorage` and can be seen by other people with access to the same browser profile; it is not encrypted by the app. `store: false` and `agentic_memory: false` prevent response storage and memory use for these calls; they are not a blanket claim about provider data handling. Review Adaption’s account settings and policies. The API limits request size, per-IP rate, concurrent analyses and daily process-level reviews. In-memory limits reset on restart and are not a substitute for an edge gateway or provider billing limit in a multi-instance deployment. `BRIEFREADY_DISABLED=true` is the emergency switch.

The local analyzer is intentionally narrow and may miss paraphrases. Cross-message reconciliation compares seven decision fields and requirement points; semantic scope changes that the analyzer misses still need a human to notice. The AI review can still misread language even when a quote matches. Users must compare the interpretation with the source. Primary user research and measured false-confirmation/abstention rates remain future validation work. Gmail, collaboration, cloud storage and authentication are deferred.

## Run locally

Requirements: Node.js 20.19+ (or 22.12+) and npm, as required by Vite 7.

```bash
npm install
npm run dev
```

The app opens at `http://localhost:5173`. Without an API key it runs the local review mode. To enable AI analysis, copy `.env.example` to `.env` and set `ADAPTION_API_KEY`. Keep the key server-side; never add it to a `VITE_` variable.

Run the local regression suite with `npm test`.

```env
ADAPTION_API_KEY=your_server_side_key
ADAPTION_MODEL=qwen3.5-397b
ADAPTION_BASE_URL=https://api.prod.adaptionlabs.ai/api/v1
ADAPTION_TIMEOUT_MS=90000
ADAPTION_MAX_OUTPUT_TOKENS=8192
ADAPTION_RECOVERY_MAX_OUTPUT_TOKENS=12288
BRIEFREADY_DISABLED=false
BRIEFREADY_MAX_REQUESTS_PER_DAY=250
```

The model name can be changed to a hosted model available to your Adaption API key; availability can vary by key. The default model is the one used in Adaption’s hosted-model quickstart. `npm run dev` starts the Vite UI and local Node API. `npm run build` creates the static client bundle. For Vercel, use the Vite preset with the repository root and set the server-side environment variables above in the project settings. `/api/analyze` and `/api/health` are provided; the analysis function sets a 300-second maximum. Each provider call has a timeout of up to 90 seconds. A review can retry once when the provider reports `max_output_tokens` or returns a completed response that fails JSON validation. Token limit recovery uses the recovery budget. Set both token budgets to values supported by your model (1024–16384). Logs record the pass, completion status, reason and token usage without request content. Add the key separately to Preview and Production environments, then deploy and verify `/api/health` plus one full review.

## Project map

```text
api/                  Vercel serverless entry points
server/               shared analysis service and local HTTP API
src/                  React UI, local project state, review utilities and styles
tests/                Labeled Node regression cases
```

## Validation and next steps

### Round 2 improvements

1. **Client response reconciliation:** separate messages, stable requirement IDs, evidence-to-message references, revisions, and user-reviewed field updates.
2. **Contradiction and scope changes:** differing confirmed values are blocked pending user action; explicit correction/removal language is captured; new and unchanged requirement points are recorded in the change history.
3. **Intelligent communication:** prioritized open questions feed concise or detailed editable email drafts, with copy and `mailto:` handoff.

### Automated test results

The current labeled suite has 63 Node test cases covering local semantic extraction, relative dates, content responsibility, evidence validation, prompt-injection text, stable IDs, multiple replies, scope changes and user decisions, email drafting, readiness, local persistence, API input limits and safe provider error mapping. Run `npm test` to reproduce. Reported as of this repository revision; provider latency and extraction-accuracy metrics have not been measured by this suite.

### Live AI evaluation

The [saved evaluation](evaluation/results/latest.md) covers eight synthetic projects and twelve messages, including conflicting dates and multiple replies. The [methodology](evaluation/README.md) explains the labels and scoring. The [manual claim review](evaluation/results/manual-audit.md) records semantic judgments for this run.

The live run on qwen3.5-397b completed 12/12 reviews and 7/7 reconciliation checks. Decision agreement was 68/84 (80.95%). The automatic scorer flagged 10/34 confirmed decisions for status or value mismatch. Manual review classified those decisions as 5 assigned to the wrong field, 1 unsupported as an acceptance criterion, and 3 supported but incomplete. The remaining mismatch was a booking and cancellation feature reasonably inferred from explicit acceptance checks. The label expected that feature field to be missing. See the audit for the claim-level judgments.

The returned reviews contained 101/101 exact source quotes after validation. Review latency was 90.7 s at p50 and 161.0 s at p95. The run observed 26 provider responses, including two recovery responses, with 19,663 input tokens and 134,114 output tokens, of which 110,375 were reasoning tokens.

These figures describe one small synthetic run. The quote gate can remove invalid evidence before scoring. Pattern matching can flag valid paraphrases and overlook unsupported elaboration. The manual audit found two unsupported assertions among 75 confirmed decisions and points, including the same acceptance interpretation in both views. It also found 11 classification errors, 3 incomplete claims and 2 non-requirement points. Further labeled cases and user walkthroughs are needed to estimate real-world accuracy.

To reproduce, set the server-side Adaption key and run npm run evaluate:ai. This uses billable provider calls and overwrites the latest automated results. The manual audit is tied to the saved run hash and must be redone for a new run.

The product plan is to use a labeled set containing vague terms, missing decisions, conflicting dates, indirect responsibilities, prompt-injection text and unsupported claims. Measure exact-quote validity, false confirmations, abstentions, latency, user corrections and task completion. Record changes from feedback and disclose reused libraries and AI assistance when preparing an event submission.

Suggested build stages:

1. **Plan and validate:** freeze the labels and output contract; interview target users; refine the wireframe and edge cases.
2. **Build:** extend the source evidence gate into a persistent, human-reviewed project conversation.
3. **Evaluate and present:** review edge cases and user feedback; document limits, architecture, contributions and actual test results; prepare a functional demo.

## License and contributions

Runtime components use React, Vite, the OpenAI JavaScript SDK configured for Adaption Labs, and Zod. Development used Codex as an AI coding assistant; all generated changes remain subject to human review. No customer research or participant feedback is claimed in this repository.

This repository is the project implementation. Check the licenses of dependencies before redistribution. Add actual participant roles, build-window evidence and measured results to the event submission rather than claiming outcomes that have not been observed.
