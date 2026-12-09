# Career Intelligence user flows

Use the index to follow a journey from its entry point through confirmation, feedback, or the next available step. The diagrams describe the current 9-stage workflow and local AI capabilities in this repository. Select an HTML link to download the interactive file and open it in a browser.

## How the journeys connect

Set up the [profile](profile.html), add [evidence](evidence.html), and save [documents](documents.html) you can reuse. Capture a listing via the 2-step [URL importer](job-capture.html) (with duplicate blocking) or through [assisted import](assisted-import.html).

Review the auto-scored [résumé & semantic preference fit](analysis.html) alongside the deterministic JD summary (with per-section neural TTS), use [triage](triage.html) to move high-conviction roles to **In preparation**, [prepare tailored PDFs and confirm submission](application.html), answer external form questions with the local **Application Assistant**, and track recruiter outreach in **Follow-up**.

## Application lifecycle overview

![Application lifecycle state chart](../diagrams/state-map.svg)

## Journey index

| Journey | What happens | Editable source |
| --- | --- | --- |
| [Build the search profile](profile.html) | A target role and profile detail unlock Documents. A saved document unlocks automatic résumé analysis. | [Archify JSON](profile.archify.json) |
| [Maintain profile evidence](evidence.html) | Evidence records supply verified examples ranked by Hybrid RAG (`qwen3-embedding:0.6b` + lexical) for tailoring and the assistant. | [Archify JSON](evidence.archify.json) |
| [Save or import a document](documents.html) | Text and imported PDFs belong to the profile library. An uploaded original can be retained by document ID. | [Archify JSON](documents.archify.json) |
| [Import a listing by URL or manually](job-capture.html) | 2-step modal fetches LinkedIn/JSON-LD details (with local AI fallback), extracts hiring contact, and blocks duplicate URLs or `company + role` pairs (`409 DUPLICATE_JOB`). | [Archify JSON](job-capture.archify.json) |
| [Import jobs with a desktop agent](assisted-import.html) | Copies a structured prompt from Sources so a desktop agent can save verified listings into **To review**. | [Archify JSON](assisted-import.archify.json) |
| [Triage and track applications](triage.html) | 9-stage stacked Kanban (`To review` → `In preparation` → `Awaiting confirmation` → `Application submitted` → `Follow-up` → `Interview` → `Offer`, plus `Closed` and `Rejected` with `Language level` reason), CV/Docs/Fit score rings, and scroll memory. | [Archify JSON](triage.archify.json) |
| [Compare a résumé & preference fit](analysis.html) | Auto-runs deterministic résumé scoring + local AI semantic position fit (`qwen3-embedding:0.6b`) in a unified card, plus deterministic JD summary & SQLite-cached neural TTS (`phonon:40m-multilingual`). | [Archify JSON](analysis.archify.json) |
| [Prepare documents & confirm submission](application.html) | Moving to **In preparation** auto-generates an HR Screen Playbook. Compose executive CV & cover-letter PDFs with quality checks, download PDFs, confirm submission, and pin **Hiring Contact & Follow-up Outreach** (`≤ 200`-char LinkedIn note + sent toggle). | [Archify JSON](application.archify.json) |
| [Optimize a prepared résumé](optimization.html) | Local Ollama (`./run.sh --local`) or optional OpenAI optimization refines drafts with before/after adjustment diffs. | [Archify JSON](optimization.archify.json) |
| Application Assistant & Saved Q&A Bank | Side panel per job supporting `Cmd+V` screenshot paste → macOS Apple Vision OCR → local `gemma4:e2b` answers grounded in CV, Hybrid RAG, repeat company history, and reusable `general` / `company_attached` Q&A entries. | [application-assistant.mjs](../../server/application-assistant.mjs) |
| [Manage the job-search roadmap](roadmap.html) | Roadmap tasks and weekly counters are saved separately from the application board. | [Archify JSON](roadmap.archify.json) |
| [Delete a saved application](delete-job.html) | Deletion requires confirmation. Related status events, evaluations, and assistant chat messages are removed with the application. | [Archify JSON](delete-job.archify.json) |
| [Explore and reset the demo](demo.html) | Demo runs in a separate browser-only workspace with synthetic job records and zero backend endpoints. | [Archify JSON](demo.archify.json) |

## How the records relate

| Record | Relationship and effect |
| --- | --- |
| Profile | Holds target roles, work and salary preferences, evidence, and documents. |
| Document | Supplies text for analysis and preparation. An imported original PDF can be retained by document ID. |
| Application | Stores the listing, 9-stage status, deterministic JD summary, excitement rating, HR screen playbook, and hiring contact outreach state. |
| Status event & Evaluation | Track stage transitions and saved résumé/document evaluation snapshots; cascade-deleted with the application. |
| Assistant chat & Q&A bank | Stores per-job chat turns (including pasted screenshot previews) and reusable `general` / `company_attached` Q&A answers. |
| Local AI caches | Persists SHA-256 keyed semantic embeddings (`evidence_embeddings`) and neural TTS WAV audio (`tts_audio_cache`) in SQLite for instant replay. |
| Triage choice & Roadmap | Record preference signals during rejection/triage and separate weekly roadmap execution tasks. |

```mermaid
erDiagram
  PROFILE ||--o{ DOCUMENT : contains
  PROFILE ||--o{ EVIDENCE : contains
  DOCUMENT ||--o| ORIGINAL_PDF : retains
  APPLICATION ||--o{ STATUS_EVENT : tracks
  APPLICATION ||--o{ EVALUATION_SNAPSHOT : saves
  APPLICATION ||--o{ JOB_CHAT_MESSAGE : records
  APPLICATION ||--o{ APPLICATION_QA_BANK : attaches
  EVIDENCE_EMBEDDINGS }o--|| PROFILE : caches
  TTS_AUDIO_CACHE }o--|| APPLICATION : accelerates
```

[SQLite tables](../../server/db.mjs) · [Profile store](../../server/profile-store.mjs) · [Evaluation snapshots](../../server/evaluations.mjs) · [Application Assistant](../../server/application-assistant.mjs) · [Local embeddings](../../server/local-embeddings.mjs)

## State chart previews

<details>
<summary>Build the search profile</summary>

![Build the search profile](profile.svg)

[Build the search profile interactive chart](profile.html) · [profile-editor-modal.tsx](../../src/components/profile-editor-modal.tsx) · [onboarding-journey.ts](../../src/domain/onboarding-journey.ts)

</details>

<details>
<summary>Maintain profile evidence</summary>

![Maintain profile evidence](evidence.svg)

[Maintain profile evidence interactive chart](evidence.html) · [profile-evidence-section.tsx](../../src/components/profile-evidence-section.tsx) · [profile-evidence-modal.tsx](../../src/components/profile-evidence-modal.tsx)

</details>

<details>
<summary>Save or import a document</summary>

![Save or import a document](documents.svg)

[Save or import a document interactive chart](documents.html) · [profile-library.tsx](../../src/components/profile-library.tsx) · [profile-store.mjs](../../server/profile-store.mjs)

</details>

<details>
<summary>Import a listing by URL or manually</summary>

![Save a listing manually](job-capture.svg)

[Save a listing manually interactive chart](job-capture.html) · [job-modal.tsx](../../src/components/job-modal.tsx) · [job-url-import.mjs](../../server/job-url-import.mjs) · [duplicate-job.ts](../../src/domain/duplicate-job.ts)

</details>

<details>
<summary>Import jobs with a desktop agent</summary>

![Import jobs with a desktop agent](assisted-import.svg)

[Import jobs with a desktop agent interactive chart](assisted-import.html) · [sources-panel.tsx](../../src/components/sources-panel.tsx) · [assisted-import-prompt.tsx](../../src/components/assisted-import-prompt.tsx) · [assisted-import.ts](../../src/domain/assisted-import.ts)

</details>

<details>
<summary>Triage and track applications</summary>

![Triage and track applications](triage.svg)

[Triage and track applications interactive chart](triage.html) · [job-board.tsx](../../src/components/job-board.tsx) · [triage-kanban-card.tsx](../../src/components/triage-kanban-card.tsx) · [types.ts](../../src/domain/types.ts)

</details>

<details>
<summary>Compare a résumé & preference fit</summary>

![Compare a résumé with a job](analysis.svg)

[Compare a résumé with a job interactive chart](analysis.html) · [curriculum-analysis.tsx](../../src/components/curriculum-analysis.tsx) · [job-preference-match.tsx](../../src/components/job-preference-match.tsx) · [jd-summary.ts](../../src/domain/jd-summary.ts)

</details>

<details>
<summary>Prepare documents, outreach & confirm submission</summary>

![Prepare documents and confirm submission](application.svg)

[Prepare documents and confirm submission interactive chart](application.html) · [application-preparation.ts](../../src/domain/application-preparation.ts) · [job-preparation.tsx](../../src/components/job-preparation.tsx) · [post-apply-outreach-card.tsx](../../src/components/post-apply-outreach-card.tsx)

</details>

<details>
<summary>Optimize a prepared résumé</summary>

![Optimize a prepared résumé](optimization.svg)

[Optimize a prepared résumé interactive chart](optimization.html) · [job-preparation.tsx](../../src/components/job-preparation.tsx) · [resume-optimization.mjs](../../server/resume-optimization.mjs) · [bff.mjs](../../server/bff.mjs)

</details>

<details>
<summary>Manage the job-search roadmap</summary>

![Manage the job-search roadmap](roadmap.svg)

[Manage the job-search roadmap interactive chart](roadmap.html) · [roadmap-view.tsx](../../src/components/roadmap-view.tsx) · [roadmap-store.mjs](../../server/roadmap-store.mjs)

</details>

<details>
<summary>Delete a saved application</summary>

![Delete a saved application](delete-job.svg)

[Delete a saved application interactive chart](delete-job.html) · [delete-confirm-modal.tsx](../../src/components/delete-confirm-modal.tsx) · [use-application-actions.ts](../../src/hooks/use-application-actions.ts) · [db.mjs](../../server/db.mjs)

</details>

<details>
<summary>Explore and reset the demo</summary>

![Explore and reset the demo](demo.svg)

[Explore and reset the demo interactive chart](demo.html) · [demo-storage.ts](../../src/adapters/demo-storage.ts) · [use-application-actions.ts](../../src/hooks/use-application-actions.ts)

</details>
