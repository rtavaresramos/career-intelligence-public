# Career Intelligence — AI Career Transition OS Plan

> **Source reference:** [`alexeygrigorev/ai-engineering-field-guide`](https://github.com/alexeygrigorev/ai-engineering-field-guide) (9,760 real 2026 job descriptions including Berlin, 1,765 interview processes, 5 transition learning paths, and `awesome.md`).
>
> **Core Principle — Dogfood First, Architect for Product:**
> Validate every capability in real daily use first while designing extensible multi-track, multi-playlist, and onboarding contracts from Day 1.
>
> **Strict Roadmap Guardrail:**
> **NEVER remove, overwrite, or reset existing user tasks in the Roadmap.** Any future Roadmap integration must be 100% additive and opt-in only.

---

## Product Vision (North Star)

When a new user downloads `career-intelligence-public` fresh and opens it locally:
1. **Diagnostic Interview (100% deterministic by default, optional CV PDF / local AI pre-fill):**
   - Captures Background (`Frontend`, `Backend`, `Full-Stack`, `Data Engineer`, `Data Scientist`, `ML Engineer`, `Other Tech`), Stack/Tools/Methodologies, Target Role/Market, and Current Search Phase (`exploring`, `portfolio`, `applying`, `interviewing`).
2. **Deterministic Track & Readiness Engine (zero LLM required):**
   - Recommends a **Primary Track** (with transparent reasoning) while letting the user browse all other tracks.
   - Selects the matching **Learning Playlist**, highlights the **Skill Gap Matrix** (Core 20% = 80% + Evaluation differentiator), and offers opt-in **Roadmap** milestones tailored to their search phase.

---

## Phased Rollout

### Horizon 1 — Dogfood on Active Search (Extensible Contracts Ready)
- [x] **Phase 1 — Learning Hub v2 (`#/learning`):**
  - Multi-track architecture (`CareerTrackId`, `SearchPhase`, `DiagnosticProfile`, `RoleArchetype`) in `src/domain/ai-field-guide.ts`.
  - Multiple playlists in `src/domain/learning-tracks.ts` (`AI Agents in Production` + `Frontend / Full-Stack → AI Engineer`).
  - **Skill Priority Radar** cross-referencing the user's `Profile` against Must-Have / High-Value / Differentiator tiers (highlighting **Evaluation — 69.3% of AI-First roles**).
  - **Case Studies & Reading Queue** curated from `awesome.md` (Anthropic, Doctolib, Uber, Spotify, Perplexity, OpenAI interview guide, Chip Huyen, Hamel Husain) with persistent read tracking.
- [x] **Phase 2 — Interview Drill, Take-Home & Deep-Dive (`Job Detail`):**
  - Deterministic **Role Archetype Badge** (`AI-First Integrator`, `FDE`, `AI-Support`, `ML / Training`).
  - **Technical Interview Drill** (curated from `interview/questions/`) + `"Practice with Local AI"` button wired into Application Assistant in Mock Interviewer mode.
  - Persistent **Take-Home Assignment Checklist** (Eval/Golden Dataset first, cost/latency breakdown, 1-command reproducible setup, 2-minute executive README) + 5-min Project Deep-Dive script.
- [x] **Phase 3 — Opt-In Roadmap Additions, Preferences Relocation & Global Board Copilot:**
  - [x] **Evaluation & Production Signal Check** in `ApplicationQualityCard` for `AI-First` roles.
  - [x] Opt-in **additive-only** AI Transition milestone suggestions in `#/roadmap` (never deleting or overwriting existing tasks).
  - [x] Move **Learned Triage Preferences** out of the Applications toolbar into a dedicated card inside **Profile (`#/perfil`)** below declared Job Search Preferences (`ProfileTriagePreferencesCard`).
  - [x] Add **Ask Assistant (Global Board Copilot)** button to the Applications Board & Table toolbar backed by `POST /api/assistant/board`, treating every saved application (`applications` + `job_summary` + `status` + `hiringContact` + Drive `historicalCompanies`) as a Hybrid RAG document (`qwen3-embedding:0.6b` + lexical + `gemma4:e2b`).

### Horizon 2 — Full Product Onboarding for New Users
- [x] **Phase 4 — Diagnostic Interview Wizard & Deterministic Track Engine:**
  - First-run onboarding wizard for empty workspaces (`career-intelligence-public`), outputting `DiagnosticProfile` and personalizing Learning + Skill Radar + opt-in additive-only Roadmap additions.
- [x] **Phase 5 — Full 5-Track Catalog & Playlists:**
  - Curated playlists and track-tagged reading sets for `Frontend / Full-Stack → AI`, `Backend → AI`, `Data Engineer → AI`, `Data Scientist → AI`, and `ML Engineer → AI`.
- [x] **Phase 6 — Product Packaging & Guided Demo Personas:**
  - 5-track persona switcher in Demo mode (`Frontend / Full-Stack → AI`, `Backend → AI`, `Data Engineer → AI`, `Data Scientist → AI`, `ML Engineer → AI`) + updated public README.
