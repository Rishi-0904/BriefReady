# BriefReady 📋

### Turn messy client conversations into clear, actionable project briefs.

**Stop guessing what your client meant. Start building with clarity.**

BriefReady transforms informal client conversations into structured, evidence-backed project briefs. It identifies what's confirmed, what's unclear, and what's missing — so freelancers and small teams can make better decisions before development begins.

Instead of manually digging through endless chats and emails, let BriefReady organize the requirements while keeping you in control.

---

## ✨ What makes BriefReady different?

Most project briefs start with incomplete information. BriefReady helps you identify those gaps before they become development problems.

- 🔍 **Smart Requirement Extraction** — Turn unstructured client messages into organized project requirements.
- 📌 **Evidence-Linked Reviews** — Every confirmed or unclear requirement is backed by an exact quote from the original conversation.
- 🚦 **Clarity & Readiness Tracking** — See what's confirmed, unclear, missing, and blocking progress.
- 🔄 **Conversation Reconciliation** — Add new client replies without losing previous messages or decisions.
- ⚖️ **Conflict Detection** — Identify contradictory requirements and review proposed changes before accepting them.
- ✉️ **Intelligent Follow-ups** — Generate prioritized clarification questions and editable client emails.
- 📬 **Gmail Project Assistant** — Search selected Gmail conversations, check relevance, review deadline risks and contradictions, ask follow-up questions, and edit a reply suggestion before confirming a send.
- 📝 **Editable Project Briefs** — Build, refine and copy your final brief and checklist.

## App pages

BriefReady has Home, a combined **Workspace and interactive guide**, and About pages. The guide lives above the request workspace, and its actions take users to the relevant project area. Once a project is reviewed, its **Brief review**, **Client conversation**, **Email assistant** and **Approvals** areas open as separate project pages. Browser-local project data and edits stay available as you move between those pages. Old `/guide` links redirect into the guide section in Workspace. Vercel's SPA rewrite in `vercel.json` keeps direct links and browser refreshes working on project URLs.

## 🚀 How it works

```mermaid
flowchart TD
    A["💬 Paste Client Conversation"] --> B["🤖 Analyze Requirements"]
    B --> C["🔍 Verify Source Evidence"]
    C --> D["📊 Review Project Clarity"]
    D --> E["🔄 Add Client Replies"]
    E --> F["⚖️ Reconcile Changes"]
    F --> G["📝 Finalize Project Brief"]
    G --> H["✉️ Generate Follow-up Questions"]
```

### The workflow

1. **Start with a conversation:** Create a project and paste the client's initial request.
2. **Analyze the details:** Extract deliverables, features, deadlines, responsibilities and constraints.
3. **Verify everything:** Check the original message alongside each extracted requirement.
4. **Track missing information:** Identify unresolved decisions and readiness blockers.
5. **Handle new replies:** Add subsequent client messages and compare them with existing requirements.
6. **Stay in control:** Accept proposed changes, retain previous decisions or ask the client for clarification.
7. **Get your brief:** Edit and export your organized project information through copyable outputs and follow-up drafts.

## 🧠 Understanding the review system

BriefReady organizes requirements into three categories:

| Status       | Meaning                                         |
| ------------ | ----------------------------------------------- |
| 🟢 Confirmed | Clearly supported by the client's message       |
| 🟡 Unclear   | Mentioned, but needs further clarification      |
| 🔴 Missing   | Important information that hasn't been provided |

The readiness score is calculated using fixed field weights, with unresolved critical decisions preventing the project from being marked ready to plan.

## 🛠️ Tech Stack

| Technology          | Purpose                                     |
| ------------------- | ------------------------------------------- |
| React + Vite        | Frontend and project workspace              |
| Node.js             | Backend API and analysis service            |
| Adaption Labs API   | AI-powered requirement analysis             |
| Zod                 | Structured response and evidence validation |
| LocalStorage        | Browser-local project persistence           |
| Upstash Redis       | Resumable AI review-job status and results (24-hour TTL) |
| Node.js Test Runner | Automated regression testing                |

## 🏗️ Architecture

BriefReady follows a simple architecture designed around evidence validation and user-controlled decisions.

```mermaid
flowchart LR
    A["React Workspace"] -->|"analysis and review-job requests"| B["Node.js API"]
    B --> C["Adaption Responses API"]
    C --> D["Zod Evidence Validation"]
    D --> B
    B <--> E["Upstash Redis<br/>Review-job state and results"]
    B -->|"validated result"| A
    A <--> F["Browser LocalStorage<br/>Projects and revision history"]
    A --> G["Reconciliation Engine"]
    G --> A
```

**Key architectural decisions:**

- **Evidence-first analysis:** AI-generated requirements must pass exact-source-quote validation.
- **Two-pass analysis:** Separate bounded extraction and verification stages.
- **Human-in-the-loop:** No conflicting requirement is silently accepted.
- **Stable requirement IDs:** Decisions remain traceable across multiple client messages.
- **Privacy-conscious API:** Provider credentials stay server-side, and requests use `store: false` and `agentic_memory: false`.

## 💻 Getting Started

Want to run BriefReady locally? Follow these steps.

### Prerequisites

- Node.js 20.19+ or 22.12+
- npm

### Installation

**1. Clone the repository**

```bash
git clone <YOUR_REPOSITORY_URL>
cd BriefReady
```

**2. Install dependencies**

```bash
npm install
```

**3. Configure environment variables (optional)**

Without an API key, BriefReady uses its local heuristic analysis mode.

For AI-powered analysis, copy `.env.example` to `.env` and configure:

```env
ADAPTION_API_KEY=your_server_side_key
ADAPTION_MODEL=qwen4-35b-a3b
ADAPTION_BASE_URL=https://api.prod.adaptionlabs.ai/api/v1

ADAPTION_TIMEOUT_MS=90000
ADAPTION_MAX_OUTPUT_TOKENS=8192
ADAPTION_RECOVERY_MAX_OUTPUT_TOKENS=12288

BRIEFREADY_DISABLED=false
BRIEFREADY_MAX_REQUESTS_PER_DAY=250
VITE_GOOGLE_CLIENT_ID=your_google_oauth_web_client_id
EMAIL_ASSISTANT_MAX_OUTPUT_TOKENS=4096
EMAIL_ASSISTANT_RECOVERY_TOKENS=6144
EMAIL_TRIAGE_MAX_OUTPUT_TOKENS=2048
EMAIL_TRIAGE_RECOVERY_TOKENS=3072
```

Enable the Gmail API in Google Cloud. Create a web OAuth client, add the local and deployed site origins, and add the account you will test with to the consent screen's test users. The assistant requests `gmail.readonly` when you connect. It asks for `gmail.send` only after you choose to send a reply. Set `VITE_GOOGLE_CLIENT_ID` locally and in Vercel. This client ID is public. Keep `ADAPTION_API_KEY` server-side and never expose it through a `VITE_` environment variable.

The Gmail assistant appears with a reviewed project. It searches Gmail using your query, then can sort up to 10 results against the active brief using their metadata and snippets. Open a conversation to load its full thread and ask for deadline checks, contradiction analysis, recommended actions, follow-up answers and an editable reply. Choose **Review and send with Gmail** to inspect the recipient and reply preview before confirming. The Gmail access token stays in page memory. If you enable five-minute checks, the search refreshes while this page remains open. Closing the page stops checks.

**4. Start the application**

```bash
npm run dev
```

Open your browser at:

`http://localhost:5173`

**5. Run tests**

```bash
npm test
```

**6. Build for production**

```bash
npm run build
```

## 📁 Project Structure

```text
BriefReady/
│
├── api/                  # Vercel serverless entry points
├── server/               # Shared analysis service and Node API
├── src/                  # React frontend and project logic
├── tests/                # Automated regression tests
│
├── evaluation/           # AI evaluation reports and methodology
├── .env.example          # Environment configuration template
└── README.md
```

## 🧪 Testing & Evaluation

BriefReady includes an automated regression suite covering important application scenarios.

\<details> \<summary>\<strong>Automated test coverage\</strong>\</summary>

The current suite contains **65 labeled Node.js test cases**, covering:

- Local semantic extraction
- Relative date interpretation
- Content responsibilities
- Evidence and quote validation
- Prompt-injection text
- Stable requirement IDs
- Multiple client replies
- Scope changes and contradictions
- Human-reviewed decisions
- Email drafting
- Readiness calculations
- Local persistence
- API input limits
- Safe provider error handling

Run the suite using:

```bash
npm test
```

\</details>

### Live AI Evaluation

The current synthetic evaluation includes:

- 12 messages
- 8 synthetic projects
- Decision agreement: 79.76%
- Unsupported claim proxy: 19.44%
- Successful review completion: 12/12
- Reconciliation checks passed: 6/7

These results are experimental and do not establish improved semantic accuracy.

To reproduce the evaluation:

```bash
npm run evaluate:ai
```

This requires a configured Adaption API key, uses billable provider calls and overwrites the latest automated report.

For detailed results, see:

- `evaluation/comparison.md`
- `evaluation/results/latest.md`
- `evaluation/README.md`

### Round 3 held-out evaluation

The frozen Round 3 check is separate from the 17-message refinement set. It covers 40 synthetic scenarios and all seven decision fields per case (280 scored fields), with contradictions, vague timing, multiple messages, ownership, acceptance tests, constraints and prompt-injection text. The runner evaluates the configured production model, persists progress, and retries a failed case at most once. Qwen4 completed all 40 reviews and agreed with 232/280 labels (82.86%); the case-cluster 95% interval is 77.86%–87.50%. It made 12 false confirmations among 131 confirmed predictions (9.16%), and all 505 retained evidence quotes matched their source. Responsibilities were the weakest field at 67.50% agreement. The labels are author-written synthetic labels, not independently adjudicated.

```bash
npm run evaluate:round3:independent
```

This uses billable Adaption calls. The case set, SHA-256-identified run and field-level report are saved under `evaluation/round3-independent/verified/`. The scenarios and labels were authored for this held-out run and were not used for prompt refinement, but they are not blinded or independently adjudicated human labels. Read `evaluation/round3-independent/methodology.md` before interpreting the agreement or false-confirmation proxy.

## In-app Gmail assistant

With a reviewed project open, use **Project Email Assistant** to connect a Google account and search Gmail with a query such as `from:client@example.com newer_than:30d`. Choose **Find emails relevant to this project** to sort up to 10 results using Gmail metadata and snippets. Open a conversation and choose **Analyze with AI** for a full-thread summary, recommended actions, deadline risks, contradiction checks and an editable reply. Ask follow-up questions in the assistant panel. **Add latest email to project** uses BriefReady's existing reply reconciliation and records the Gmail message ID to prevent duplicate imports.

Judges and reviewers can choose **Try sample inbox** to exercise relevance sorting, email analysis, follow-up chat and reply suggestions without a Google account or OAuth setup. Demo Mode uses a fictional Northstar Studio project and sample emails, calls the same Adaption assistant endpoint, and lets users copy the suggested reply. It never sends or imports demo messages.

The assistant uses result snippets for project relevance sorting. It retrieves full message content only after you open a selected thread, then sends that thread and project context to the configured Adaption model only when you ask for analysis. Gmail access tokens stay in page memory and are not saved in LocalStorage. The optional five-minute search refresh reads message metadata while the BriefReady page is open. Sending is a separate user action with a recipient and reply preview confirmation.

Google OAuth setup:

1. Enable the Gmail API in the Google Cloud project.
2. Create or configure a web OAuth client. Add `http://localhost:5173` and the deployed BriefReady origin to authorized JavaScript origins.
3. Set the OAuth consent screen to Testing and add your Gmail account as a test user while evaluating.
4. The app requests `https://www.googleapis.com/auth/gmail.readonly` on connection. It requests `https://www.googleapis.com/auth/gmail.send` only after you choose to send a reply.
5. Set `VITE_GOOGLE_CLIENT_ID` in local `.env` and the Vercel project environment, then redeploy.

Google classifies Gmail read access as restricted and Gmail send access as sensitive. Public availability may require OAuth verification, and server-side processing of restricted Gmail data may require a security assessment. See [Gmail scope requirements](https://developers.google.com/workspace/gmail/api/auth/scopes) and [Google restricted-scope verification](https://developers.google.com/identity/protocols/oauth2/production-readiness/restricted-scope-verification).

## 🔐 Privacy & Limitations

BriefReady is designed to keep users in control of their project information.

A few things worth knowing:

- Projects and conversation history are stored in browser LocalStorage. There are no BriefReady user accounts.
- Upstash Redis stores resumable AI review-job status, progress and results for 24 hours. It is not the project database or cross-device project sync. Vercel requires the Upstash environment variables for review jobs; local development falls back to process memory.
- LocalStorage is not encrypted by the application.
- AI analysis sends request content to Adaption when AI mode is enabled. Gmail result snippets go to Adaption when you request relevance sorting; full thread text goes only for a conversation you choose to analyze.
- The Gmail connection requests read-only message access and permission to send. Production use with public Google accounts may require Google OAuth verification. Google classifies `gmail.readonly` as restricted, which can require a security assessment for server-side processing.
- Exact quote validation does not guarantee that an AI interpretation is correct.
- Local heuristic analysis is intentionally conservative and may miss paraphrased requirements.
- Users should avoid submitting passwords, API keys or sensitive personal information.

The application also includes request-size limits, rate limiting, concurrency limits and an emergency disable switch.

## 🗺️ What's Next?

BriefReady is still evolving. Some areas we're looking to improve include:

- 👥 Primary user interviews and usability testing.
- 🎯 Better semantic extraction and evaluation accuracy.
- 🔍 Improved detection of subtle scope changes.
- 📈 More comprehensive evaluation using labeled real-world-style scenarios.
- 🤝 Future collaboration and cloud-storage capabilities.

These are planned improvements, not currently implemented features.


---

\<p align="center">
&#x20; \*\*BriefReady — Less guessing. More building.\*\* 🚀
\</p>
