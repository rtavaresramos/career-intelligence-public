import { classifyRoleArchetype } from './ai-field-guide.ts';
import type { Evidence } from './profile.ts';
import type { JobApplication } from './types.ts';

export type DrillCategory = 'theory-rag' | 'system-design' | 'deep-dive' | 'coding-behavioral';

export interface InterviewDrillQuestion {
  id: string;
  category: DrillCategory;
  title: string;
  question: string;
  seniorSignals: readonly string[];
  tags: readonly string[];
  matchPattern?: RegExp;
}

export interface TakeHomeCheckItem {
  id: string;
  label: string;
  why: string;
  critical?: boolean;
}

export const DRILL_CATEGORY_LABELS: Record<DrillCategory, string> = {
  'theory-rag': 'Theory, RAG & Evals',
  'system-design': 'AI System Design',
  'deep-dive': 'Project Deep-Dive',
  'coding-behavioral': 'Coding & Behavioral',
};

export const INTERVIEW_DRILL_BANK: readonly InterviewDrillQuestion[] = [
  // Theory, RAG & Evals
  {
    id: 'drill-eval-golden',
    category: 'theory-rag',
    title: 'Evaluating an LLM feature without vibes',
    question: 'How would you build an evaluation loop for a production AI feature before shipping prompt or model changes?',
    seniorSignals: [
      'Start with a small golden dataset (30-100 real failure-prone cases) versioned in repo.',
      'Combine deterministic assertions (JSON schema, citations, latency, cost) with LLM-as-a-judge calibrated against human labels.',
      'Gate CI/CD or prompt updates on regression thresholds instead of manual spot checks.',
    ],
    tags: ['Evals', '69% AI-First'],
    matchPattern: /\b(ai|llm|eval|agent|rag|prompt|model)\b/i,
  },
  {
    id: 'drill-rag-hybrid',
    category: 'theory-rag',
    title: 'Fixing poor RAG retrieval quality',
    question: 'Users complain your RAG assistant hallucinates or misses obvious facts from docs. How do you debug and fix it?',
    seniorSignals: [
      'Separate retrieval errors from generation errors first (measure recall@k before touching the prompt).',
      'Upgrade from pure vector search to Hybrid Search (BM25/lexical + semantic embeddings) + reranking.',
      'Inspect chunking boundaries, metadata filters, and enforce grounded citations with refusal fallback.',
    ],
    tags: ['RAG', 'Search'],
    matchPattern: /\b(rag|search|vector|embedding|retrieval|knowledge|document)\b/i,
  },
  {
    id: 'drill-when-not-agent',
    category: 'theory-rag',
    title: 'Workflow vs. autonomous agent',
    question: 'When should you NOT use an autonomous AI agent, and what do you build instead?',
    seniorSignals: [
      'Avoid open-ended agent loops when steps are predictable, latency-sensitive, or high-stakes (billing, compliance).',
      'Prefer deterministic workflows with narrow, schema-validated LLM calls at specific decision points.',
      'Add bounded retries, tool allowlists, and human-in-the-loop approval before external side effects.',
    ],
    tags: ['Agents', 'Judgment'],
    matchPattern: /\b(agent|agentic|workflow|mcp|tool|orchestrat)\b/i,
  },
  {
    id: 'drill-cost-latency',
    category: 'theory-rag',
    title: 'Controlling LLM cost and latency',
    question: 'An AI feature works great in staging, but p95 latency is 12 seconds and API spend is climbing fast. What do you do?',
    seniorSignals: [
      'Route easy tasks to smaller/local models and reserve frontier models for hard reasoning steps.',
      'Stream tokens to cut perceived latency, cache deterministic/embedding steps, and cap context windows.',
      'Instrument per-feature token spend, cache hit rate, and TTFT (time to first token).',
    ],
    tags: ['Cost & Latency', 'Production'],
  },
  // AI System Design
  {
    id: 'drill-sd-gateway',
    category: 'system-design',
    title: 'Designing a resilient LLM Gateway / BFF',
    question: 'Design the backend architecture for an enterprise AI assistant serving multiple teams with strict GDPR and uptime requirements.',
    seniorSignals: [
      'Central BFF/Gateway handling auth, PII redaction, tenant isolation, rate limits, and provider fallbacks.',
      'Async job queue + SSE/WebSocket streaming for long-running tasks with idempotent retries.',
      'Structured telemetry (prompt version, model, tokens, latency, user feedback) feeding offline evals.',
    ],
    tags: ['System Design', 'GDPR'],
    matchPattern: /\b(gdpr|enterprise|platform|gateway|bff|api|backend|scale)\b/i,
  },
  {
    id: 'drill-sd-ux-uncertainty',
    category: 'system-design',
    title: 'Designing AI UX for uncertainty',
    question: 'How do you design full-stack product UX when model outputs are probabilistic and occasionally wrong?',
    seniorSignals: [
      'Design progressive trust: show sources/citations, confidence cues, and editable drafts before committing actions.',
      'Use optimistic UI, streaming partial states, and graceful deterministic fallbacks when the model times out.',
      'Capture lightweight thumbs-up/edits as implicit feedback data to grow the golden eval set.',
    ],
    tags: ['Product UX', 'Full-Stack'],
    matchPattern: /\b(react|typescript|frontend|product|ux|ui|full[- ]?stack)\b/i,
  },
  {
    id: 'drill-sd-guardrails',
    category: 'system-design',
    title: 'Guardrails & prompt injection defense',
    question: 'How do you protect an AI system that reads untrusted external content (URLs, PDFs, emails) from prompt injection and data leaks?',
    seniorSignals: [
      'Treat all external content as untrusted data; separate system instructions from data payloads.',
      'Enforce least-privilege tool scopes, SSRF checks on URL fetchers, and schema validation on outputs.',
      'Run deterministic post-checks (PII/secret/jargon scanners) before returning or persisting outputs.',
    ],
    tags: ['Security', 'Guardrails'],
  },
  // Project Deep-Dive
  {
    id: 'drill-deep-dive-evals',
    category: 'deep-dive',
    title: 'Defending architecture trade-offs',
    question: 'Walk me through an AI system you built end-to-end: what failed first, how did you measure quality, and what would you redesign today?',
    seniorSignals: [
      'Lead with the real user problem and constraints (privacy, latency, zero cloud cost) before naming tools.',
      'Give one concrete failure story (e.g., OCR timeout or cover letter score regression) and the measurable fix.',
      'Show honest trade-offs (e.g., deterministic rules vs. local LLM, SQLite caching vs. external vector DB).',
    ],
    tags: ['Deep-Dive', 'Ownership'],
  },
  {
    id: 'drill-deep-dive-production',
    category: 'deep-dive',
    title: 'From prototype to production',
    question: 'What did you have to build around the LLM call to make your project actually reliable in daily use?',
    seniorSignals: [
      'Highlight the unglamorous 80%: strict validation, fallbacks, caching, bundle isolation, automated tests, and UX states.',
      'Quantify the impact (e.g., 34s OCR timeout -> 6s native multimodal vision; 0ms cached TTS replay).',
    ],
    tags: ['Production', 'Reliability'],
  },
  // Coding & Behavioral
  {
    id: 'drill-coding-progressive',
    category: 'coding-behavioral',
    title: 'Progressive live coding + AI tooling',
    question: 'How do you approach a 60-minute progressive implementation round (e.g., building a rate limiter, crawler, or tool runner) with AI tools allowed?',
    seniorSignals: [
      'Clarify edge cases and data model first; keep the first milestone simple and cleanly testable.',
      'Narrate trade-offs aloud; verify every AI-generated block with unit tests and edge-case walkthroughs.',
      'Keep functions modular so requirements 2 and 3 extend cleanly without a rewrite.',
    ],
    tags: ['Live Coding', 'AI Tools'],
  },
  {
    id: 'drill-behavioral-pushback',
    category: 'coding-behavioral',
    title: 'Pushing back on hype with product judgment',
    question: 'Tell me about a time you simplified a complex technical or AI proposal to ship faster without hurting quality.',
    seniorSignals: [
      'Frame around user outcome, delivery risk, and maintenance cost rather than personal preference.',
      'Explain how you validated the simpler approach with data or a quick prototype.',
    ],
    tags: ['Behavioral', 'Seniority'],
  },
];

export const TAKE_HOME_CHECKLIST: readonly TakeHomeCheckItem[] = [
  {
    id: 'th-evals-first',
    label: 'Start with a small Evaluation / Golden Dataset',
    why: 'Top hiring red flag in 2026: submitting an AI take-home with zero evals or test cases.',
    critical: true,
  },
  {
    id: 'th-cost-latency',
    label: 'Include a Cost & Latency breakdown in the README',
    why: 'Shows production engineering judgment (tokens/request, p95 latency, caching/model choices).',
    critical: true,
  },
  {
    id: 'th-reproducible',
    label: '1-command reproducible setup (.env.example + clear run steps)',
    why: 'Reviewers spend minutes, not hours — broken local setup kills strong solutions.',
  },
  {
    id: 'th-tests-errors',
    label: 'Automated tests + graceful LLM failure/fallback handling',
    why: 'Proves you engineer around non-deterministic APIs (timeouts, bad JSON, rate limits).',
  },
  {
    id: 'th-readme-tradeoffs',
    label: '2-minute executive README (Architecture + Trade-offs + Next Steps)',
    why: 'Explains why you chose each component and what you intentionally left out for scope.',
  },
  {
    id: 'th-logging',
    label: 'Basic structured logging / trace of prompts, latency & outcomes',
    why: 'Demonstrates build -> evaluate -> deploy -> operate mindset.',
  },
];

export function selectDrillsForJob(
  job: Pick<JobApplication, 'role' | 'company' | 'jobDescription'>,
): { archetypeLabel: string; questions: InterviewDrillQuestion[] } {
  const archetype = classifyRoleArchetype(job);
  const corpus = `${job.role} ${job.company} ${job.jobDescription}`;

  const scored = INTERVIEW_DRILL_BANK.map((q) => {
    const matched = q.matchPattern ? q.matchPattern.test(corpus) : false;
    return { q, score: matched ? 2 : 1 };
  });

  scored.sort((a, b) => b.score - a.score);
  return {
    archetypeLabel: archetype.label,
    questions: scored.map((item) => item.q),
  };
}

export function buildDeepDiveOutline(
  job: Pick<JobApplication, 'company' | 'role'>,
  evidence: readonly Evidence[],
): { projectTitle: string; bullets: string[] } {
  const firstTitle =
    evidence[0]?.text.split(/\r?\n/)[0]?.replace(/^#+\s*/, '').trim() ||
    'Career Intelligence (Local-First AI Workspace)';
  return {
    projectTitle: firstTitle,
    bullets: [
      `1. User Problem (45s): Frame why you built ${firstTitle} and connect its core constraint (privacy, reliability, or speed) to ${job.company}.`,
      '2. Architecture (60s): Walk through the end-to-end flow (UI -> BFF/API -> Hybrid RAG / Local LLM -> SQLite cache) without drowning in boilerplate.',
      '3. Evals & Quality (60s): Explain how you measured quality objectively (deterministic rubric + non-regression guards, not vibes-based checks).',
      '4. Failure & Fix (45s): Share one real bottleneck you hit (e.g., latency/timeout or score regression) and the concrete fix with numbers.',
      `5. Trade-offs & Next Steps (45s): State what you intentionally kept simple and how you would scale it for ${job.company}'s production traffic.`,
    ],
  };
}

const TAKE_HOME_STORAGE_PREFIX = 'career-intelligence:take-home:v1:';

export function readTakeHomeChecks(jobId: string): string[] {
  if (typeof window === 'undefined' || !jobId) return [];
  try {
    const raw = window.localStorage.getItem(`${TAKE_HOME_STORAGE_PREFIX}${jobId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function writeTakeHomeChecks(jobId: string, checkedIds: readonly string[]): void {
  if (typeof window === 'undefined' || !jobId) return;
  try {
    window.localStorage.setItem(`${TAKE_HOME_STORAGE_PREFIX}${jobId}`, JSON.stringify(checkedIds));
  } catch {
    // Ignore storage errors
  }
}
