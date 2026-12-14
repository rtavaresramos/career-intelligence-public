# Career Intelligence

Career Intelligence is a local-first workspace for managing a job search. Capture listings by URL or desktop agent, score résumé and preference fit locally, summarize job descriptions with neural read-aloud, tailor executive CV and cover-letter PDFs, answer application forms with a local AI assistant, and track post-apply outreach through a 9-stage Kanban board.

## What you can do

| Area | Capabilities |
| --- | --- |
| Applications & pipeline | Import jobs via a 2-step URL modal (LinkedIn guest HTML, JSON-LD, local AI fallback) with automatic duplicate blocking, or via desktop-agent prompt. Track 9 stages (`To review`, `In preparation`, `Awaiting confirmation`, `Application submitted`, `Follow-up`, `Interview`, `Offer`, `Closed`, `Rejected`) in a stacked Kanban board with hover elevation, CV/Docs/Fit score rings, 3-star excitement focus, and persistent scroll position. |
| Analysis & intelligence | Auto-run live résumé scoring on job open alongside local AI semantic preference fit (`qwen3-embedding:0.6b`), deterministic Role Archetype classification (`AI-First Integrator`, `FDE`, `AI-Support`, `ML / Training`, `Product / Full-Stack`), deterministic structured JD summaries (`Summary \| Original`), per-section local neural TTS (`phonon:40m-multilingual`) with SQLite audio caching, and application quality checks (AI clichés, template leaks, internal jargon, keyword coverage, repeat-company detection, and Evaluation & Production signal checks for `AI-First` roles). |
| Document preparation | Compose executive CV and cover-letter PDFs with shared letterhead geometry, emoji-safe sanitization, fair cover-letter grading, before/after adjustment diffs, and one-click manual submission confirmation. |
| Assistant, drills & outreach | Open the local Application Assistant side panel (`Cmd+V` screenshot paste → macOS Apple Vision OCR → `gemma4:e2b` + Hybrid RAG + Saved Q&A Bank in `general` or `company_attached` scopes) or the Global Board Copilot (`Ask Assistant` backed by `POST /api/assistant/board`) across all saved applications. Practice with curated Technical Interview Drills (wired to Mock Interviewer mode), persistent Take-Home Assignment Checklists, 5-minute Project Deep-Dive scripts, automatic HR Screen Playbooks, and a Hiring Contact & Follow-up Outreach card (`≤ 200`-char LinkedIn note + sent status toggle). |
| Learning Hub & Diagnostic OS | Complete the 100% deterministic **Diagnostic Interview Wizard** (zero LLM required) to get a personalized transition track across 5 paths (`Frontend / Full-Stack → AI`, `Backend → AI`, `Data Engineer → AI`, `Data Scientist → AI`, `ML Engineer → AI`) plus `AI Agents in Production`. Track curated video/course playlists, cross-reference your profile against the **Skill Priority Radar** (highlighting Evaluation — 69.3% of AI-First roles), and read track-filtered **Case Studies & Field Guide** resources. |
| Profile, evidence & roadmap | Maintain profile evidence, imported PDFs (with original retention), learned triage preferences, saved Q&A memory, funnel activity overview, and an execution roadmap with opt-in additive-only AI Transition milestones (never overwriting existing tasks). |
| Demo | Explore a separate browser-only workspace with synthetic fixtures, a 5-track **Demo Persona Switcher**, zero backend references, and instant reset. |

## Install and run

Requires Node.js 24 and pnpm. Clone this repository, then run:

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Open [the local workspace](http://127.0.0.1:4190). The public starter uses SQLite under `~/.career-intelligence-starter` by default. To run against a separate workspace, export `CAREER_INTELLIGENCE_DATA_DIR` before starting the app. Follow the recovery guide below to restore the saved data on a new machine.

Run `pnpm dev:demo` and open [the demo](http://127.0.0.1:4191) to try the synthetic workspace. The demo has its own browser storage and supports reset from the interface.

## Restore private data

This repository includes an encrypted snapshot of the existing SQLite stores. To restore one, follow the [recovery guide](recovery/README.md) using the matching recovery key, which is stored separately from GitHub.

## Local AI mode (Ollama, zero cloud cost)

Local scoring, deterministic JD summaries, and document preparation work without any API key. To run 100% locally with Ollama (semantic preference fit, Hybrid RAG embeddings, Application Assistant, URL fallback, and neural TTS):

```sh
./run.sh --local
```

Default local models (configurable via `.env`):

| Capability | Default model | Notes |
| --- | --- | --- |
| Application Assistant & URL fallback | `gemma4:e2b` (fallback `ministral-3:8b`, `qwen3.5:9b`) | Fast local chat with `think: false` and macOS Apple Vision OCR for pasted form screenshots |
| Semantic fit & Hybrid RAG | `qwen3-embedding:0.6b` | Cached in SQLite by SHA-256 hash |
| Per-section Read Aloud (TTS) | `phonon:40m-multilingual` | Cached as WAV BLOBs in SQLite (`tts_audio_cache`) with browser voice fallback |

For optional cloud résumé optimization, set `OPENAI_API_KEY` in your environment or a local `.env` file based on `.env.example`. `CAREER_RESUME_MODEL` overrides the default model.

## Assisted job import

1. Open **Sources** and enable the job boards you want the agent to check.
2. Enter optional search criteria and select **Copy import prompt** (or **Preview prompt**).
3. Paste the prompt into a desktop agent with web and local browser access while Career Intelligence is running, or click **Add job** directly in **Applications** to paste a listing URL into the 2-step importer.
4. Duplicate URLs (including normalized LinkedIn job IDs) and duplicate `company + role` pairs are blocked automatically.

## Feature map, state chart, and user flows

| Map | What it shows | Editable source |
| --- | --- | --- |
| [Feature map](docs/diagrams/feature-map.html) | Applications, analysis, document preparation, local AI assistant, and demo | [Archify JSON](docs/diagrams/feature-map.archify.json) |
| [Application lifecycle state chart](docs/diagrams/state-map.html) | Full 9-stage pipeline including Follow-up, outreach, and terminal branches | [Archify JSON](docs/diagrams/state-map.archify.json) |
| [User flow guide](docs/flows/README.md) | State charts for common journeys, SQLite ER diagram, and implementation links | Archify JSON in the guide |

Download any HTML file and open it in a browser to explore the interactive diagram. The maps describe the shared app features and link to source code in the public edition.

### Feature map preview

![Feature map](docs/diagrams/feature-map.svg)

### Application lifecycle state chart

![Application lifecycle state chart](docs/diagrams/state-map.svg)

[Browse all state charts and data relationships](docs/flows/README.md).

## Development checks

```sh
pnpm typecheck
pnpm test
pnpm build:personal
pnpm build:demo
pnpm check:demo-bundle
```
