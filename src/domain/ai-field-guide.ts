import type { Profile } from './profile.ts';

// Extensible contracts prepared for Horizon 2 (Onboarding & Multi-Track Product)
export type CareerTrackId =
  | 'frontend-to-ai'
  | 'backend-to-ai'
  | 'data-eng-to-ai'
  | 'ds-to-ai'
  | 'ml-to-ai';

export type SearchPhase = 'exploring' | 'portfolio' | 'applying' | 'interviewing';

export type RoleArchetype =
  | 'ai-first'
  | 'fde'
  | 'ai-support'
  | 'ml-training'
  | 'product-eng';

export type BackgroundTrackDiscipline =
  | 'frontend'
  | 'fullstack'
  | 'backend'
  | 'data-engineering'
  | 'data-science'
  | 'ml-engineering'
  | 'other';

export type AiExperienceTier = 'none' | 'api-demos' | 'production-ai';

export interface DiagnosticProfile {
  primaryTrack: CareerTrackId;
  secondaryTracks: CareerTrackId[];
  searchPhase: SearchPhase;
  background: BackgroundTrackDiscipline;
  aiExperience: AiExperienceTier;
  coreTools: string[];
  methodologies: string[];
  targetRole: string;
  reason: string;
  completedAt?: string;
}

export interface CareerTrackMeta {
  id: CareerTrackId;
  title: string;
  shortTitle: string;
  timeline: string;
  uniqueEdge: string;
  primaryGap: string;
}

export const CAREER_TRACK_META: Record<CareerTrackId, CareerTrackMeta> = {
  'frontend-to-ai': {
    id: 'frontend-to-ai',
    title: 'Frontend / Full-Stack → AI Engineer',
    shortTitle: 'Frontend / Full-Stack',
    timeline: '2–3 months',
    uniqueEdge: 'You can own the entire AI product end-to-end: UI, streaming UX, BFF/APIs, RAG, and evals.',
    primaryGap: 'Backend/FastAPI APIs, retrieval pipelines, and LLM evaluation harnesses.',
  },
  'backend-to-ai': {
    id: 'backend-to-ai',
    title: 'Backend → AI Engineer',
    shortTitle: 'Backend Engineer',
    timeline: '2–3 months',
    uniqueEdge: 'AI Engineering is 80% software engineering: APIs, reliability, caching, and latency are already your strengths.',
    primaryGap: 'Structured LLM outputs, hybrid RAG search, agent loops, and golden-dataset evals.',
  },
  'data-eng-to-ai': {
    id: 'data-eng-to-ai',
    title: 'Data Engineer → AI Engineer',
    shortTitle: 'Data Engineer',
    timeline: '3–4 months',
    uniqueEdge: 'Production RAG needs ingestion, chunking, and search pipelines — your native data-engineering strength.',
    primaryGap: 'Application-layer APIs (FastAPI/Node), agent orchestration, and automated LLM evals.',
  },
  'ds-to-ai': {
    id: 'ds-to-ai',
    title: 'Data Scientist → AI Engineer',
    shortTitle: 'Data Scientist',
    timeline: '2–3 months',
    uniqueEdge: 'You already hold the #1 2026 differentiator: statistical evaluation, golden datasets, and error analysis.',
    primaryGap: 'Production engineering habits: typed APIs, Docker, CI/CD, and resilient service boundaries.',
  },
  'ml-to-ai': {
    id: 'ml-to-ai',
    title: 'ML Engineer → AI Engineer',
    shortTitle: 'ML Engineer',
    timeline: '4–6 weeks',
    uniqueEdge: 'Shortest transition: you already understand embeddings, inference, and deployment at scale.',
    primaryGap: 'Product/agentic patterns (MCP, tool orchestration) and LLM-native evals (LangSmith/Langfuse).',
  },
};

export type SkillTier = 'must-have' | 'high-value' | 'differentiator';

export interface FieldGuideSkill {
  id: string;
  label: string;
  tier: SkillTier;
  marketNote: string;
  matchPattern: RegExp;
}

export interface EvaluatedSkill extends FieldGuideSkill {
  presentInProfile: boolean;
}

export type ReadingCategory = 'architecture' | 'interviews' | 'books-courses';

export interface CuratedResource {
  id: string;
  title: string;
  source: string;
  category: ReadingCategory;
  summary: string;
  url: string;
  tags: readonly string[];
  tracks?: readonly CareerTrackId[];
}

export const SKILL_TIER_META: Record<SkillTier, { label: string; description: string }> = {
  'must-have': {
    label: 'Must-have (Core 20% = 80%)',
    description: 'Baseline skills expected in the vast majority of AI-First engineering roles.',
  },
  'high-value': {
    label: 'High-value (Production Stack)',
    description: 'Engineering depth that lets you ship and operate reliable full-stack AI systems.',
  },
  differentiator: {
    label: 'Differentiators (2026 Hiring Bar)',
    description: 'High-signal capabilities that separate strong senior offers from generic prompt demos.',
  },
};

export const FIELD_GUIDE_SKILLS: readonly FieldGuideSkill[] = [
  // Must-have
  {
    id: 'python-or-ts',
    label: 'TypeScript / Python',
    tier: 'must-have',
    marketNote: 'TypeScript for full-stack AI products; Python for deep AI ecosystem',
    matchPattern: /\b(typescript|python)\b/i,
  },
  {
    id: 'llm-apis',
    label: 'LLM APIs & Structured Output',
    tier: 'must-have',
    marketNote: 'Tool calling, JSON schema outputs, retries, and provider abstraction',
    matchPattern: /\b(openai|anthropic|claude|llm|ollama|prompt|structured output|gemini)\b/i,
  },
  {
    id: 'rag-search',
    label: 'RAG & Hybrid Search',
    tier: 'must-have',
    marketNote: 'Chunking, embeddings, lexical + semantic retrieval',
    matchPattern: /\b(rag|embedding|vector|retrieval|hybrid search|semantic search)\b/i,
  },
  {
    id: 'docker-cloud',
    label: 'Docker & Cloud Deployment',
    tier: 'must-have',
    marketNote: 'Containerized deployment on AWS, GCP, or Azure',
    matchPattern: /\b(docker|aws|gcp|azure|cloud|container|vercel|cloudflare)\b/i,
  },
  // High-value
  {
    id: 'backend-apis',
    label: 'Node.js / FastAPI Backends',
    tier: 'high-value',
    marketNote: 'BFFs, async streaming endpoints, auth, and rate limiting',
    matchPattern: /\b(node\.?js|fastapi|express|bff|rest api|graphql|backend)\b/i,
  },
  {
    id: 'databases',
    label: 'PostgreSQL / SQLite / Redis',
    tier: 'high-value',
    marketNote: 'Relational state, caching, and persistence for AI workflows',
    matchPattern: /\b(postgres|postgresql|sqlite|redis|sql|database)\b/i,
  },
  {
    id: 'cicd-testing',
    label: 'CI/CD & Automated Testing',
    tier: 'high-value',
    marketNote: '71% of AI-First roles expect production engineering rigor',
    matchPattern: /\b(ci\/cd|github actions|playwright|vitest|jest|testing|tdd|kubernetes|k8s)\b/i,
  },
  // Differentiators
  {
    id: 'evals',
    label: 'AI Evaluation & Golden Datasets',
    tier: 'differentiator',
    marketNote: '69.3% of AI-First roles ask for evals — #1 hiring & take-home signal',
    matchPattern: /\b(eval|evals|evaluation|golden dataset|llm-as-a-judge|benchmark|langsmith|langfuse)\b/i,
  },
  {
    id: 'agents-mcp',
    label: 'Agents, Tool Use & MCP',
    tier: 'differentiator',
    marketNote: 'Controlled agent loops, MCP servers, and human-in-the-loop guardrails',
    matchPattern: /\b(agent|agentic|mcp|model context protocol|langgraph|tool use|orchestration)\b/i,
  },
  {
    id: 'observability-guardrails',
    label: 'LLMOps, Guardrails & Cost/Latency',
    tier: 'differentiator',
    marketNote: 'Tracing, token/latency budgets, safety rails, and fallback routing',
    matchPattern: /\b(llmops|observability|tracing|datadog|guardrails|latency|monitoring)\b/i,
  },
  {
    id: 'vector-dbs',
    label: 'Vector Databases (pgvector / Qdrant)',
    tier: 'differentiator',
    marketNote: 'Dedicated or hybrid vector indexing for production retrieval',
    matchPattern: /\b(pgvector|qdrant|pinecone|chroma|milvus|weaviate|vespa)\b/i,
  },
];

export function evaluateSkillRadar(
  profile?: Partial<Profile> | null,
  diagnostic?: Pick<DiagnosticProfile, 'coreTools' | 'methodologies' | 'targetRole'> | null,
): EvaluatedSkill[] {
  const corpus = [
    profile?.targetRole ?? '',
    ...(profile?.targetRoles ?? []),
    profile?.skills ?? '',
    profile?.experience ?? '',
    profile?.courses ?? '',
    ...(diagnostic?.coreTools ?? []),
    ...(diagnostic?.methodologies ?? []),
    diagnostic?.targetRole ?? '',
  ].join('\n');

  return FIELD_GUIDE_SKILLS.map((skill) => ({
    ...skill,
    presentInProfile: corpus.trim().length > 0 && skill.matchPattern.test(corpus),
  }));
}

export const CURATED_FIELD_GUIDE_RESOURCES: readonly CuratedResource[] = [
  // Architecture & Case Studies
  {
    id: 'anthropic-effective-agents',
    title: 'Building Effective Agents',
    source: 'Anthropic Engineering',
    category: 'architecture',
    summary: 'The canonical guide on when to use simple composable workflows vs. autonomous agents.',
    url: 'https://www.anthropic.com/engineering/building-effective-agents',
    tags: ['Agents', 'Architecture'],
  },
  {
    id: 'anthropic-contextual-retrieval',
    title: 'Contextual Retrieval for Production RAG',
    source: 'Anthropic Engineering',
    category: 'architecture',
    summary: 'How combining contextual embeddings with BM25 hybrid search cuts retrieval failure rates dramatically.',
    url: 'https://www.anthropic.com/news/contextual-retrieval',
    tags: ['RAG', 'Hybrid Search'],
  },
  {
    id: 'doctolib-alfred',
    title: 'Alfred: Production AI Assistant at 17k Daily Messages',
    source: 'Doctolib Engineering',
    category: 'architecture',
    summary: 'Real European HealthTech case study covering guardrails, latency, and GDPR compliance in production.',
    url: 'https://medium.com/doctolib',
    tags: ['Europe', 'Production', 'GDPR'],
  },
  {
    id: 'spotify-honk',
    title: 'Honk: Spotify Coding Agent (1,500+ Merged PRs)',
    source: 'Spotify Engineering',
    category: 'architecture',
    summary: 'How Spotify deployed background coding agents with strict verification and engineering guardrails.',
    url: 'https://engineering.atspotify.com/',
    tags: ['Agents', 'DevTools'],
  },
  {
    id: 'uber-genai-gateway',
    title: 'Uber GenAI Gateway across 60+ Use Cases',
    source: 'Uber Engineering',
    category: 'architecture',
    summary: 'Centralized LLM routing, cost governance, rate limiting, and observability at enterprise scale.',
    url: 'https://www.uber.com/blog/engineering/',
    tags: ['LLMOps', 'Gateway'],
  },
  // Official Interview Guides
  {
    id: 'field-guide-interview',
    title: 'AI Engineering Field Guide — Interview Process & Questions',
    source: 'Alexey Grigorev (GitHub)',
    category: 'interviews',
    summary: 'Synthesis of 1,765 JDs and 100+ candidate reports covering theory, coding, system design, and take-homes.',
    url: 'https://github.com/alexeygrigorev/ai-engineering-field-guide/tree/main/interview',
    tags: ['Interviews', 'Take-Home'],
  },
  {
    id: 'field-guide-frontend-path',
    title: 'Transition Guide: From Frontend Engineer to AI Engineer',
    source: 'AI Engineering Field Guide',
    category: 'interviews',
    summary: 'Why full-stack TypeScript engineers have a strong end-to-end advantage and which backend/AI gaps to close first.',
    url: 'https://github.com/alexeygrigorev/ai-engineering-field-guide/blob/main/learning-paths/from-frontend-engineer.md',
    tags: ['Transition', 'Frontend → AI'],
    tracks: ['frontend-to-ai'],
  },
  {
    id: 'field-guide-backend-path',
    title: 'Transition Guide: From Backend Engineer to AI Engineer',
    source: 'AI Engineering Field Guide',
    category: 'interviews',
    summary: 'How to leverage API, concurrency, and distributed-systems skills while adding structured LLM outputs, RAG, and evals.',
    url: 'https://github.com/alexeygrigorev/ai-engineering-field-guide/blob/main/learning-paths/from-backend-engineer.md',
    tags: ['Transition', 'Backend → AI'],
    tracks: ['backend-to-ai'],
  },
  {
    id: 'field-guide-data-eng-path',
    title: 'Transition Guide: From Data Engineer to AI Engineer',
    source: 'AI Engineering Field Guide',
    category: 'interviews',
    summary: 'How ingestion, chunking, and search-pipeline expertise map directly to production RAG and agentic data layers.',
    url: 'https://github.com/alexeygrigorev/ai-engineering-field-guide/blob/main/learning-paths/from-data-engineer.md',
    tags: ['Transition', 'Data Eng → AI'],
    tracks: ['data-eng-to-ai'],
  },
  {
    id: 'field-guide-ds-path',
    title: 'Transition Guide: From Data Scientist to AI Engineer',
    source: 'AI Engineering Field Guide',
    category: 'interviews',
    summary: 'Turn experimentation and statistical evaluation rigor into production-grade typed APIs, Docker services, and CI/CD eval gates.',
    url: 'https://github.com/alexeygrigorev/ai-engineering-field-guide/blob/main/learning-paths/from-data-scientist.md',
    tags: ['Transition', 'Data Science → AI'],
    tracks: ['ds-to-ai'],
  },
  {
    id: 'field-guide-ml-path',
    title: 'Transition Guide: From ML Engineer to AI Engineer',
    source: 'AI Engineering Field Guide',
    category: 'interviews',
    summary: 'Fast-track 4–6 week bridge from model training and inference infra into agentic orchestration, MCP, and LLM-native evals.',
    url: 'https://github.com/alexeygrigorev/ai-engineering-field-guide/blob/main/learning-paths/from-ml-engineer.md',
    tags: ['Transition', 'ML → AI'],
    tracks: ['ml-to-ai'],
  },
  {
    id: 'field-guide-portfolio',
    title: 'Portfolio Projects That Pass Hiring Manager Review',
    source: 'AI Engineering Field Guide',
    category: 'interviews',
    summary: 'Domain-first selection, evaluation-first bar, and 2-minute README structure (build → evaluate → deploy → operate).',
    url: 'https://github.com/alexeygrigorev/ai-engineering-field-guide/tree/main/portfolio',
    tags: ['Portfolio', 'Evals'],
  },
  // Books & Courses
  {
    id: 'chip-huyen-ai-engineering',
    title: 'AI Engineering (Book, 2025)',
    source: 'Chip Huyen (O’Reilly)',
    category: 'books-courses',
    summary: 'End-to-end reference on foundation models, evaluation methodology, RAG, agents, and production optimization.',
    url: 'https://www.oreilly.com/library/view/ai-engineering/9781098166298/',
    tags: ['Book', 'Architecture'],
  },
  {
    id: 'hamel-evals',
    title: 'Your AI Product Needs Evals',
    source: 'Hamel Husain',
    category: 'books-courses',
    summary: 'Practical guide to building golden datasets, error analysis, and LLM-as-a-judge loops without over-engineering.',
    url: 'https://hamel.dev/blog/posts/evals/',
    tags: ['Evals', 'Must-Read'],
  },
  {
    id: 'applied-llms',
    title: 'What We Learned from a Year of Building with LLMs',
    source: 'Applied LLMs (Yan, Bischof, Frye, Husain, Liu, Shankar)',
    category: 'books-courses',
    summary: 'Tactical, operational, and strategic lessons from practitioners shipping LLM products to production.',
    url: 'https://applied-llms.org/',
    tags: ['Production', 'Best Practices'],
  },
  {
    id: 'llm-zoomcamp',
    title: 'LLM Zoomcamp (Free Hands-On Course)',
    source: 'DataTalks.Club',
    category: 'books-courses',
    summary: 'Free open-source course covering RAG, vector search, evaluation, monitoring, and deployment end-to-end.',
    url: 'https://github.com/DataTalksClub/llm-zoomcamp',
    tags: ['Course', 'Hands-On'],
  },
];

const READING_STORAGE_KEY = 'career-intelligence:field-guide-read:v1';

export function readCompletedResourceIds(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(READING_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string') : [];
  } catch {
    return [];
  }
}

export function writeCompletedResourceIds(ids: readonly string[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(READING_STORAGE_KEY, JSON.stringify(ids));
  } catch {
    // Ignore storage quota errors
  }
}

export interface RoleArchetypeClassification {
  id: RoleArchetype;
  label: string;
  isAiFirst: boolean;
  hint: string;
}

export function classifyRoleArchetype(job: { role: string; jobDescription: string }): RoleArchetypeClassification {
  const title = job.role ?? '';
  const corpus = `${title}\n${job.jobDescription ?? ''}`;

  if (/\b(forward[- ]deployed|fde\b|solutions engineer|customer[- ]facing ai)\b/i.test(title)) {
    return {
      id: 'fde',
      label: 'Forward Deployed (FDE)',
      isAiFirst: true,
      hint: 'Customer-embedded AI builder: highlight rapid prototyping, evals, and stakeholder ownership.',
    };
  }
  if (/\b(research scientist|pre-?training|rlhf|foundation model|cuda|kernel|ml scientist)\b/i.test(title)) {
    return {
      id: 'ml-training',
      label: 'ML / Model Training',
      isAiFirst: true,
      hint: 'Model-training focus: verify research/PyTorch depth expectations vs. applied AI integration.',
    };
  }
  if (
    /\b(ai|llm|genai|agent|agentic|rag|mcp|openai|anthropic|langchain|langgraph|prompt engineering)\b/i.test(title)
    || (corpus.match(/\b(llm|rag|agentic|openai|anthropic|embedding|langchain|mcp|evals?|guardrails|prompt)\b/gi)?.length ?? 0) >= 3
  ) {
    return {
      id: 'ai-first',
      label: 'AI-First Integrator',
      isAiFirst: true,
      hint: '69% of AI-First roles screen for evaluation thinking, production reliability, and cost/latency trade-offs.',
    };
  }
  if (/\b(ai|ml|machine learning|data platform|analytics)\b/i.test(corpus)) {
    return {
      id: 'ai-support',
      label: 'AI-Support / Platform',
      isAiFirst: false,
      hint: 'Core software/platform role supporting AI features: emphasize clean architecture and full-stack delivery.',
    };
  }
  return {
    id: 'product-eng',
    label: 'Product / Full-Stack',
    isAiFirst: false,
    hint: 'Product engineering track: emphasize end-to-end UX, velocity, and measurable business outcomes.',
  };
}

export function hasAiEvaluationSignal(text: string): boolean {
  return /\b(eval|evals|evaluation|golden dataset|llm-as-a-judge|benchmark|observability|tracing|latency|token cost|guardrails|langsmith|langfuse|regression test)\b/i.test(
    text ?? '',
  );
}

export interface SuggestedRoadmapMilestone {
  id: string;
  phaseId: 'phase-1' | 'phase-2' | 'phase-3';
  group: string;
  title: string;
  tag: 'Portfolio' | 'GitHub' | 'LinkedIn' | 'CV & Profile' | 'Interview Prep' | 'Outreach' | 'Admin' | 'Parallel +1';
}

export const AI_TRANSITION_MILESTONES: readonly SuggestedRoadmapMilestone[] = [
  {
    id: 'ai-fg-golden-evals',
    phaseId: 'phase-1',
    group: 'AI Transition Pack',
    title: 'Add a golden dataset & regression eval check to flagship AI project (69% AI-First signal)',
    tag: 'Portfolio',
  },
  {
    id: 'ai-fg-cost-latency-readme',
    phaseId: 'phase-1',
    group: 'AI Transition Pack',
    title: 'Document cost, latency, fallbacks & 2-min architecture trade-offs in flagship README',
    tag: 'GitHub',
  },
  {
    id: 'ai-fg-hybrid-rag-drill',
    phaseId: 'phase-2',
    group: 'AI Transition Pack',
    title: 'Run 2 progressive coding + AI System Design drills (Hybrid RAG, Gateway, Guardrails, Evals)',
    tag: 'Interview Prep',
  },
  {
    id: 'ai-fg-linkedin-case',
    phaseId: 'phase-2',
    group: 'AI Transition Pack',
    title: 'Publish a short technical teardown on local AI / Evals / Hybrid RAG on LinkedIn',
    tag: 'LinkedIn',
  },
];

export interface DiagnosticInput {
  background: BackgroundTrackDiscipline;
  aiExperience: AiExperienceTier;
  coreTools: string[];
  methodologies: string[];
  targetRole: string;
  searchPhase: SearchPhase;
}

export function recommendCareerTrack(input: DiagnosticInput): DiagnosticProfile {
  const scores: Record<CareerTrackId, number> = {
    'frontend-to-ai': 0,
    'backend-to-ai': 0,
    'data-eng-to-ai': 0,
    'ds-to-ai': 0,
    'ml-to-ai': 0,
  };

  if (input.background === 'frontend' || input.background === 'fullstack') scores['frontend-to-ai'] += 10;
  if (input.background === 'backend') scores['backend-to-ai'] += 10;
  if (input.background === 'data-engineering') scores['data-eng-to-ai'] += 10;
  if (input.background === 'data-science') scores['ds-to-ai'] += 10;
  if (input.background === 'ml-engineering') scores['ml-to-ai'] += 10;
  if (input.background === 'other') {
    scores['frontend-to-ai'] += 5;
    scores['backend-to-ai'] += 5;
  }

  const toolCorpus = input.coreTools.join(' ').toLowerCase();
  if (/react|typescript|next\.?js|vue|ui\/ux/.test(toolCorpus)) scores['frontend-to-ai'] += 3;
  if (/node|fastapi|distributed|postgres|docker|kubernetes/.test(toolCorpus)) scores['backend-to-ai'] += 2;
  if (/spark|airflow|dbt|etl|pipeline|warehouse|kafka/.test(toolCorpus)) scores['data-eng-to-ai'] += 3;
  if (/pandas|jupyter|statistics|experimentation|sql/.test(toolCorpus)) scores['ds-to-ai'] += 3;
  if (/pytorch|fine-?tun|gpu|inference|mlflow/.test(toolCorpus)) scores['ml-to-ai'] += 3;

  const ordered = (Object.keys(scores) as CareerTrackId[]).sort((a, b) => scores[b] - scores[a]);
  const primaryTrack = ordered[0];
  const secondaryTracks = ordered.slice(1, 3);
  const meta = CAREER_TRACK_META[primaryTrack];

  const expNote =
    input.aiExperience === 'none'
      ? 'Start with LLM APIs + structured outputs + your first end-to-end RAG pipeline before agent frameworks.'
      : input.aiExperience === 'api-demos'
        ? 'Focus next on Hybrid RAG, controlled agents/MCP, and automated evaluations to cross the production bar.'
        : 'Double down on System Design, cost/latency benchmarks, and 69% AI-First evaluation rigor.';

  return {
    primaryTrack,
    secondaryTracks,
    searchPhase: input.searchPhase,
    background: input.background,
    aiExperience: input.aiExperience,
    coreTools: input.coreTools,
    methodologies: input.methodologies,
    targetRole: input.targetRole.trim() || 'AI Engineer',
    reason: `${meta.uniqueEdge} ${expNote}`,
    completedAt: new Date().toISOString(),
  };
}

export interface DemoPersonaPreset {
  id: string;
  label: string;
  input: DiagnosticInput;
}

export const DEMO_DIAGNOSTIC_PERSONAS: readonly DemoPersonaPreset[] = [
  {
    id: 'persona-frontend',
    label: 'Frontend / Full-Stack → AI',
    input: {
      background: 'fullstack',
      aiExperience: 'api-demos',
      coreTools: ['TypeScript / React', 'Node.js / Express', 'Docker & CI/CD', 'PostgreSQL / SQLite'],
      methodologies: ['Product Discovery', 'Design Systems', 'Automated Testing'],
      targetRole: 'Senior AI Product Engineer',
      searchPhase: 'applying',
    },
  },
  {
    id: 'persona-backend',
    label: 'Backend → AI Engineer',
    input: {
      background: 'backend',
      aiExperience: 'api-demos',
      coreTools: ['Python / FastAPI', 'Node.js / Go', 'PostgreSQL / Redis', 'Docker & Kubernetes'],
      methodologies: ['API Design', 'Observability & SLAs', 'Distributed Systems'],
      targetRole: 'AI Systems Engineer',
      searchPhase: 'interviewing',
    },
  },
  {
    id: 'persona-data-eng',
    label: 'Data Engineer → AI',
    input: {
      background: 'data-engineering',
      aiExperience: 'none',
      coreTools: ['Python / SQL', 'ETL Pipelines / Airflow / dbt', 'Vector DBs', 'Cloud & Docker'],
      methodologies: ['Data Modeling', 'Pipeline Reliability', 'Search Indexing'],
      targetRole: 'AI Data & RAG Engineer',
      searchPhase: 'portfolio',
    },
  },
  {
    id: 'persona-data-sci',
    label: 'Data Scientist → AI',
    input: {
      background: 'data-science',
      aiExperience: 'api-demos',
      coreTools: ['Python / Pandas', 'Evaluation & Metrics', 'Jupyter / SQL', 'LLM APIs'],
      methodologies: ['Statistical Evals', 'A/B Experimentation', 'Error Analysis'],
      targetRole: 'Applied AI Engineer',
      searchPhase: 'exploring',
    },
  },
  {
    id: 'persona-ml-eng',
    label: 'ML Engineer → AI',
    input: {
      background: 'ml-engineering',
      aiExperience: 'production-ai',
      coreTools: ['Python / FastAPI', 'PyTorch / Inference', 'Docker / Cloud / K8s', 'Vector DBs / Embeddings'],
      methodologies: ['MLOps / Observability', 'Evaluation & Testing', 'API & System Architecture'],
      targetRole: 'Staff AI Engineer',
      searchPhase: 'interviewing',
    },
  },
];

const DIAGNOSTIC_STORAGE_KEY = 'career-intelligence:diagnostic:v1';
const DIAGNOSTIC_DISMISSED_KEY = 'career-intelligence:diagnostic-dismissed:v1';

export function readDiagnosticProfile(): DiagnosticProfile | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(DIAGNOSTIC_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && typeof parsed.primaryTrack === 'string'
      ? (parsed as DiagnosticProfile)
      : null;
  } catch {
    return null;
  }
}

export function writeDiagnosticProfile(profile: DiagnosticProfile): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(DIAGNOSTIC_STORAGE_KEY, JSON.stringify(profile));
    window.localStorage.removeItem(DIAGNOSTIC_DISMISSED_KEY);
    window.dispatchEvent(new CustomEvent('ci:diagnostic-updated', { detail: profile }));
  } catch {
    // Ignore storage errors
  }
}

export function readDiagnosticDismissed(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(DIAGNOSTIC_DISMISSED_KEY) === '1';
  } catch {
    return false;
  }
}

export function setDiagnosticDismissed(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(DIAGNOSTIC_DISMISSED_KEY, '1');
  } catch {
    // Ignore storage errors
  }
}
