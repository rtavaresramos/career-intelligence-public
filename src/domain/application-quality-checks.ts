import {
  classifyRoleArchetype,
  hasAiEvaluationSignal,
  type RoleArchetypeClassification,
} from './ai-field-guide.ts';
import type { JobApplication, JobStatus } from './types.ts';

export interface RepeatCompanyMatch {
  id: string;
  company: string;
  role: string;
  status: JobStatus | 'Histórico (Drive)';
  createdAt: string;
  count?: number;
}

export interface ThreeStarFocusMetrics {
  activeTotal: number;
  ratedActive: number;
  threeStarActive: number;
  threeStarPct: number;
}

export interface KeywordCoverageReport {
  keywords: string[];
  covered: string[];
  missing: string[];
}

export interface ApplicationQualityReport {
  aiCliches: string[];
  templateLeaks: string[];
  internalJargon: string[];
  roleTrackDrift: string[];
  keywordCoverage: KeywordCoverageReport;
  estimatedPages: number;
  withinTwoPages: boolean;
  germanAnschreibenRecommended: boolean;
  hasCoverLetter: boolean;
  knockoutHints: string[];
  followUpDue: boolean;
  daysSinceApplied: number | null;
  roleArchetype: RoleArchetypeClassification;
  aiEvalSignalPresent: boolean;
  aiEvalSignalMissing: boolean;
}

const COMPANY_SUFFIXES = /\b(gmbh|ag|ug|se|inc|llc|ltd|co\.?\s*kg|kg|corp|corporation|bv|sarl|sas|ltda)\b/gi;

export function normalizeCompanyKey(company: string): string {
  return company
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(COMPANY_SUFFIXES, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function findRepeatCompanyApplications(
  job: Pick<JobApplication, 'id' | 'company'>,
  allApplications: readonly JobApplication[],
  historicalCompanies: readonly { company: string; count: number; roles: string[] }[] = [],
): RepeatCompanyMatch[] {
  const targetKey = normalizeCompanyKey(job.company);
  if (!targetKey) return [];
  const boardMatches: RepeatCompanyMatch[] = allApplications
    .filter((other) => other.id !== job.id && normalizeCompanyKey(other.company) === targetKey)
    .map((other) => ({
      id: other.id,
      company: other.company,
      role: other.role,
      status: other.status,
      createdAt: other.createdAt,
    }));

  const historyMatches: RepeatCompanyMatch[] = historicalCompanies
    .filter((entry) => normalizeCompanyKey(entry.company) === targetKey)
    .map((entry) => ({
      id: `hist:${normalizeCompanyKey(entry.company)}`,
      company: entry.company,
      role: entry.roles.length ? entry.roles.join(', ') : `${entry.count} past application(s)`,
      status: 'Histórico (Drive)',
      createdAt: '',
      count: entry.count,
    }));

  return [...boardMatches, ...historyMatches];
}

const INACTIVE_STATUSES = new Set<JobStatus>(['Encerrada', 'Rejeitada']);

export function computeThreeStarFocus(
  applications: readonly Pick<JobApplication, 'status' | 'excitementRating'>[],
): ThreeStarFocusMetrics {
  const active = applications.filter((app) => !INACTIVE_STATUSES.has(app.status));
  const rated = active.filter((app) => app.excitementRating != null);
  const threeStar = rated.filter((app) => app.excitementRating === 3);
  return {
    activeTotal: active.length,
    ratedActive: rated.length,
    threeStarActive: threeStar.length,
    threeStarPct: rated.length ? Math.round((threeStar.length / rated.length) * 100) : 0,
  };
}

export const AI_CLICHE_PHRASES = [
  'delve',
  'realm',
  'vibrant',
  'embark',
  'dive into',
  'seamlessly',
  'pivotal role',
  'cutting-edge',
  'testament to',
  'spearheaded',
  'thrive in a collaborative',
  'leverage my',
  'leveraged a wide range',
  'rich tapestry',
  'ever-evolving landscape',
  "in today's fast-paced",
  'fostering a culture',
] as const;

export function detectBannedDashes(text: string): string[] {
  if (!text) return [];
  const hits: string[] = [];
  if (/\u2014/.test(text)) hits.push('em-dash (—)');
  if (/--/.test(text)) hits.push('double hyphen (--)');
  return hits;
}

export function deslopDashes(text: string): string {
  if (!text) return text;
  return text
    // Replace spaced em-dash or double-hyphen with a clean single hyphen separator
    .replace(/[ \t]*(?:\u2014|--)[ \t]*/g, ' - ')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/ +([,.;:!?])/g, '$1');
}

export function detectAiCliches(text: string): string[] {
  if (!text.trim()) return [];
  const lower = text.toLowerCase();
  return AI_CLICHE_PHRASES.filter((phrase) => {
    const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`\\b${escaped}\\b`, 'i').test(lower);
  });
}

const TEMPLATE_LEAK_PATTERNS: readonly [string, RegExp][] = [
  ['Target role: ...', /\btarget role\s*:/i],
  ['focus is a clear match', /\bfocus\s+is\s+a\s+clear\s+match\b/i],
  ['Strong fit for your ...', /\bstrong fit for your\b/i],
  ['Unfilled bracket placeholder', /\[(?:company|role|position|job title|your name|date)[^\]]*\]/i],
  ['Unfilled mustache placeholder', /\{\{[^}]+\}\}/],
];

export function detectTemplateLeaks(text: string): string[] {
  if (!text.trim()) return [];
  return TEMPLATE_LEAK_PATTERNS
    .filter(([, pattern]) => pattern.test(text))
    .map(([label]) => label);
}

const INTERNAL_JARGON_PATTERNS: readonly [string, RegExp][] = [
  ['Internal ticket ID', /\b[A-Z]{2,5}-\d{2,5}\b/],
  ['Internal sprint / epic reference', /\b(?:sprint|epic)\s*#?\d+\b/i],
  ['Internal phase codename', /\b\d+-phase\b/i],
  ['Internal wiki / Slack link', /\b(?:confluence|jira)\s+(?:page|ticket|board)\b/i],
];

export function detectInternalJargon(text: string): string[] {
  if (!text.trim()) return [];
  return INTERNAL_JARGON_PATTERNS
    .filter(([, pattern]) => pattern.test(text))
    .map(([label]) => label);
}

export function detectRoleTrackDrift(
  job: Pick<JobApplication, 'role' | 'jobDescription'>,
): string[] {
  const title = job.role;
  const warnings: string[] = [];
  if (/\b(?:technical project manager|project manager|\btpm\b|scrum master|agile coach)\b/i.test(title)) {
    warnings.push('Title looks like TPM/Project Management rather than hands-on AI-Native / Product Engineering.');
  }
  if (/\b(?:principal|staff|head of|vp of|director|engineering manager)\b/i.test(title)) {
    warnings.push('Title is Staff/Principal/Management scope — verify seniority expectations before investing full effort.');
  }
  if (/\b(?:adtech|retail media)\b/i.test(title)) {
    warnings.push('Specialized AdTech / Retail Media track — check domain fit before applying.');
  }
  if (/\b(?:java|golang|\bgo\b|c#|c\+\+|ruby on rails)\s+(?:engineer|developer)\b/i.test(title)) {
    warnings.push('Primary backend language in title differs from your core TypeScript / Node.js stack.');
  }
  return warnings;
}

const KNOWN_JD_KEYWORDS: readonly [string, RegExp][] = [
  ['TypeScript', /\btypescript\b/i],
  ['React', /\breact(?:\.?js)?\b/i],
  ['Next.js', /\bnext\.?js\b/i],
  ['Vue', /\bvue(?:\.?js|\s*3)?\b/i],
  ['Nuxt', /\bnuxt(?:\.?js|\s*3)?\b/i],
  ['Astro', /\bastro\b/i],
  ['Node.js', /\bnode(?:\.?js)?\b/i],
  ['Tailwind CSS', /\btailwind\b/i],
  ['OpenAI API', /\bopenai\b/i],
  ['LLMs', /\bllms?\b|large language models?/i],
  ['AI Agents', /\b(?:ai\s+)?agents?\b|agentic/i],
  ['MCP', /\bmcp\b|model context protocol/i],
  ['RAG', /\brag\b|retrieval[- ]augmented/i],
  ['LangChain', /\blangchain\b/i],
  ['Python', /\bpython\b/i],
  ['PostgreSQL', /\bpostgres(?:ql)?\b/i],
  ['GraphQL', /\bgraphql\b/i],
  ['REST APIs', /\brest(?:ful)?\s*apis?\b|\bopenapi\b/i],
  ['Design Systems', /\bdesign systems?\b/i],
  ['Module Federation', /\bmodule federation\b|micro[- ]?frontends?/i],
  ['Playwright / Cypress', /\b(?:playwright|cypress)\b/i],
  ['A/B Testing', /\ba\/b\s*test(?:ing|s)?\b|experimentation/i],
  ['Analytics / Observability', /\b(?:analytics|observability|datadog|posthog|mixpanel|ga4)\b/i],
  ['GCP / AWS / Cloud', /\b(?:gcp|google cloud|aws|azure|firebase|docker|terraform)\b/i],
  ['Localization (i18n)', /\b(?:i18n|locali[sz]ation|multilingual)\b/i],
  ['Product Engineering', /\bproduct engineer(?:ing)?\b|product[- ]minded/i],
];

export function extractJdKeywords(jobDescription: string, max = 7): string[] {
  const found: string[] = [];
  for (const [label, pattern] of KNOWN_JD_KEYWORDS) {
    if (pattern.test(jobDescription)) {
      found.push(label);
      if (found.length >= max) break;
    }
  }
  return found;
}

export function evaluateKeywordCoverage(cvText: string, jobDescription: string, max = 7): KeywordCoverageReport {
  const keywords = extractJdKeywords(jobDescription, max);
  const covered: string[] = [];
  const missing: string[] = [];
  for (const label of keywords) {
    const entry = KNOWN_JD_KEYWORDS.find(([name]) => name === label);
    if (entry && entry[1].test(cvText)) {
      covered.push(label);
    } else {
      missing.push(label);
    }
  }
  return { keywords, covered, missing };
}

export function detectKnockoutHints(job: Pick<JobApplication, 'location' | 'jobDescription'>): string[] {
  const text = `${job.location ?? ''} ${job.jobDescription}`;
  const hints: string[] = [];
  if (/\b(?:fluent|native|c1|c2|verhandlungssicher|muttersprachlich)\s+german\b|\bgerman\s*(?:\(|:)?\s*(?:fluent|native|c1|c2)\b/i.test(text)) {
    hints.push('German C1/native language requirement detected — verify before investing full effort.');
  }
  if (/\b(?:expertise|expert|strong|5\+\s*years?)\s+(?:in|with)\s+python\b/i.test(text)) {
    hints.push('Deep Python expertise listed as a core requirement — frame your TypeScript/Node.js + AI depth clearly.');
  }
  if (/\bon-?site\b/i.test(text) && !/\b(?:hybrid|remote)\b/i.test(text)) {
    hints.push('Appears On-site only (conflicts with your Hybrid/Remote preference).');
  }
  return hints;
}

export function evaluateApplicationQuality(
  job: Pick<JobApplication, 'role' | 'location' | 'jobDescription' | 'status' | 'appliedAt'>,
  cvText: string,
  letterText?: string | null,
  nowMs = Date.now(),
): ApplicationQualityReport {
  const combinedText = `${cvText}\n${letterText ?? ''}`;
  const aiCliches = [...detectAiCliches(combinedText), ...detectBannedDashes(combinedText)];
  const templateLeaks = detectTemplateLeaks(combinedText);
  const internalJargon = detectInternalJargon(combinedText);
  const roleTrackDrift = detectRoleTrackDrift(job);
  const keywordCoverage = evaluateKeywordCoverage(cvText, job.jobDescription, 7);
  const wordCount = cvText.trim() ? cvText.trim().split(/\s+/).length : 0;
  const estimatedPages = Math.max(1, Math.ceil(wordCount / 480));
  const withinTwoPages = estimatedPages <= 2;

  const isGermanMarket = /\b(?:berlin|germany|deutschland|munich|münchen|hamburg|frankfurt|dach|gmbh)\b/i.test(
    `${job.location ?? ''} ${job.jobDescription}`,
  );
  const hasCoverLetter = Boolean(letterText && letterText.trim().length > 40);
  const germanAnschreibenRecommended = isGermanMarket && !hasCoverLetter;
  const knockoutHints = detectKnockoutHints(job);

  let daysSinceApplied: number | null = null;
  if (job.status === 'Aplicado' && job.appliedAt) {
    const appliedMs = Date.parse(job.appliedAt);
    if (Number.isFinite(appliedMs)) {
      daysSinceApplied = Math.max(0, Math.floor((nowMs - appliedMs) / (1000 * 60 * 60 * 24)));
    }
  }
  const followUpDue = job.status === 'Aplicado' && (daysSinceApplied === null || daysSinceApplied >= 3);
  const roleArchetype = classifyRoleArchetype(job);
  const aiEvalSignalPresent = hasAiEvaluationSignal(combinedText);
  const aiEvalSignalMissing = roleArchetype.isAiFirst && !aiEvalSignalPresent;

  return {
    aiCliches,
    templateLeaks,
    internalJargon,
    roleTrackDrift,
    keywordCoverage,
    estimatedPages,
    withinTwoPages,
    germanAnschreibenRecommended,
    hasCoverLetter,
    knockoutHints,
    followUpDue,
    daysSinceApplied,
    roleArchetype,
    aiEvalSignalPresent,
    aiEvalSignalMissing,
  };
}
