# BriefReady

BriefReady turns one informal project request into an evidence-linked draft brief. It keeps the original request in view, separates Confirmed, Unclear and Missing details, and leaves the final interpretation and client handoff with the user.

## Product plan

### Problem and users

Freelancers and small delivery teams often receive requests in chat or email without enough detail to estimate or deliver safely. The first version is for a freelancer or small team member who needs to identify stated scope, open decisions and useful follow-up questions. The client is a secondary user who benefits from short, neutral questions.

The supplied brief uses secondary survey findings as evidence of the problem and calls out that primary interviews have not yet been done. Before judging impact, the team should interview about five target users and run a small walkthrough study. Treat that as planned validation, not completed research.

### Product workflow

1. Paste one request.
2. Review extracted requirements against exact phrases in the source.
3. See confirmed details, unclear wording and missing decisions separately.
4. Edit the proposed brief, checklist and prioritized client questions.
5. Copy the material for a human-reviewed client conversation.

### MVP scope

- One request per review; no accounts, saved requests, batch jobs, integrations or auto-send.
- Extract deliverables, features, constraints, dates, responsibilities, content and acceptance criteria.
- Keep evidence quotes for every Confirmed or Unclear item. A missing decision has no fabricated quote.
- Build brief fields only from Confirmed details. Every unresolved field starts as `To be confirmed`.
- Keep the original request beside the review and highlight a cited phrase when selected.
- Let users edit and copy the brief, checklist and questions.
- Use a server-side, two-pass Adaption Labs Responses API review when an Adaption API key is configured. With no key, use a clearly identified conservative local heuristic review.

### Architecture and design decisions

- **React + Vite:** fast, responsive single-page interface with no account or persistence layer.
- **Node HTTP API:** keeps provider credentials off the browser, enforces input limits and throttling, and can run locally. `api/` exposes the same analysis service as Vercel serverless functions.
- **Adaption Labs Responses API:** the OpenAI JavaScript SDK is pointed at Adaption’s Responses-compatible endpoint. Two bounded passes use no tools, request `store: false`, and return JSON under a server-defined contract.
- **Zod evidence gate:** validates response shape and exact source quote matches. Invalid evidence cannot remain Confirmed. Obvious API tokens, private-key blocks and credential assignments are masked before model submission. The user still reviews meaning before copying.
- **No database:** request text is held in browser memory for the active page only and is not written to application logs or storage.
- **Clipboard API:** copying is the only handoff in this MVP.

### Visual design

- **Direction:** quiet, precise and source-led. The page uses a near-black `#0f1012` ground, flat graphite surfaces, thin outline borders and a pale blue `#b4d3ff` accent reserved for primary actions and evidence cues.
- **Type:** Host Grotesk Variable for display headings and Instrument Sans Variable for reading text and controls. Both are bundled through Fontsource so the page does not rely on a remote font request.
- **Opening:** split hero copy and a framed, clearly illustrative review preview. The live request composer follows immediately, so the main action is available without scrolling far.
- **Page sequence:** request format strip, three evidence-led feature rows, a three-step workflow, the Confirmed/Unclear/Missing explanation, MVP scope, six accessible FAQs, and a high-contrast closing action.
- **Truthful proof:** no fictional customer quotes, partner logos or invented plan prices. The design uses real request formats and product behavior as its visual proof.
- **Responsive behavior:** desktop uses shared 1200px content edges and paired reading columns; at tablet and phone widths the hero, evidence views, output editor and navigation reflow into a readable single-column order.
- **Controls:** visible keyboard focus, explicit labels, editable text areas, native expandable FAQ controls, custom accessible checklist states, reduced-motion handling and matching dark browser surfaces.

### Responsible design and known limits

The UI discloses whether analysis is local or sent to Adaption. Do not paste secrets or sensitive personal information. `store: false` and `agentic_memory: false` prevent response storage and memory use for these calls; they are not a blanket claim about provider data handling. Review Adaption’s account settings and policies. The API limits request size, per-IP rate, concurrent analyses and daily process-level reviews. In-memory limits reset on restart and are not a substitute for an edge gateway or provider billing limit in a multi-instance deployment. `BRIEFREADY_DISABLED=true` is the emergency switch.

The local analyzer is intentionally narrow and may miss paraphrases. The AI review can still misread language even when a quote matches. Users must compare the interpretation with the source. Primary user research, a labeled edge-case set and measured false-confirmation/abstention rates remain future validation work.

## Run locally

Requirements: Node.js 20.19+ (or 22.12+) and npm, as required by Vite 7.

```bash
npm install
npm run dev
```

The app opens at `http://localhost:5173`. Without an API key it runs the local review mode. To enable AI analysis, copy `.env.example` to `.env` and set `ADAPTION_API_KEY`. Keep the key server-side; never add it to a `VITE_` variable.

```env
ADAPTION_API_KEY=your_server_side_key
ADAPTION_MODEL=qwen3.5-397b
ADAPTION_BASE_URL=https://api.prod.adaptionlabs.ai/api/v1
ADAPTION_TIMEOUT_MS=120000
BRIEFREADY_DISABLED=false
BRIEFREADY_MAX_REQUESTS_PER_DAY=250
```

The model name can be changed to a hosted model available to your Adaption API key; availability can vary by key. The default model is the one used in Adaption’s hosted-model quickstart. `npm run dev` starts the Vite UI and local Node API. `npm run build` creates the static client bundle. For Vercel, deploy the repository with the environment variables above; the `/api/analyze` and `/api/health` functions are provided.

## Project map

```text
api/                  Vercel serverless entry points
server/               shared analysis service and local HTTP API
src/                  React UI, review utilities and styles
```

## Validation and next steps

The product plan is to use a labeled set containing vague terms, missing decisions, conflicting dates, indirect responsibilities, prompt-injection text and unsupported claims. Measure exact-quote validity, false confirmations, abstentions, latency, user corrections and task completion. Record changes from feedback and disclose reused libraries and AI assistance when preparing an event submission.

Suggested build stages:

1. **Plan and validate:** freeze the labels and output contract; interview target users; refine the wireframe and edge cases.
2. **Build:** implement the one-request flow, source evidence gate, safe draft editor and abuse controls.
3. **Evaluate and present:** review edge cases and user feedback; document limits, architecture, contributions and actual test results; prepare a functional demo.

## License and contributions

This repository is the project implementation. Check the licenses of dependencies before redistribution. Add actual participant roles, build-window evidence and measured results to the event submission rather than claiming outcomes that have not been observed.
