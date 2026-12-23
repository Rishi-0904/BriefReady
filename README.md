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
- 📝 **Editable Project Briefs** — Build, refine and copy your final brief and checklist.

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
| Node.js Test Runner | Automated regression testing                |

## 🏗️ Architecture

BriefReady follows a simple architecture designed around evidence validation and user-controlled decisions.

```mermaid
flowchart LR
    A["React Workspace"] --> B["Node.js API"]
    B --> C["Adaption Responses API"]
    C --> D["Zod Evidence Validation"]
    D --> A
    A --> E["LocalStorage"]
    A --> F["Reconciliation Engine"]
    F --> A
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
ADAPTION_MODEL=qwen3.5-397b
ADAPTION_BASE_URL=https://api.prod.adaptionlabs.ai/api/v1

ADAPTION_TIMEOUT_MS=90000
ADAPTION_MAX_OUTPUT_TOKENS=8192
ADAPTION_RECOVERY_MAX_OUTPUT_TOKENS=12288

BRIEFREADY_DISABLED=false
BRIEFREADY_MAX_REQUESTS_PER_DAY=250
```

Keep your API key on the server. Never expose it through a `VITE_` environment variable.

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

## 🔐 Privacy & Limitations

BriefReady is designed to keep users in control of their project information.

A few things worth knowing:

- Projects and conversation history are stored in browser LocalStorage.
- There are currently no user accounts, cloud synchronization or automatic email sending.
- LocalStorage is not encrypted by the application.
- AI analysis sends request content to Adaption when AI mode is enabled.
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

## 🤝 Contributing

Contributions, suggestions and bug reports are welcome!

If you have ideas for improving requirement extraction, evidence validation, project workflows or the overall experience, feel free to open an issue or submit a pull request.

## 📄 License

Add your project's chosen license here before publishing.

---

\<p align="center">
&#x20; \*\*BriefReady — Less guessing. More building.\*\* 🚀
\</p>
