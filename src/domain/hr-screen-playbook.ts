import {
  cleanCompanyName,
  cleanRoleTitle,
  selectTailoredClosingQuestions,
} from './interview-question-bank.ts';
import type { Evidence, ProfileState } from './profile.ts';
import type { JobApplication } from './types.ts';

export type ExcitementRating = 1 | 2 | 3;

export interface PlaybookEvidenceRef {
  id: string;
  title: string;
  snippet: string;
  score: number;
}

export interface ArchPitch {
  ancestry: string;
  role: string;
  conquest: string;
  hook: string;
}

export interface SalaryScript {
  jdMentionsSalary: boolean;
  bufferedMin: number | null;
  bufferedMax: number | null;
  currency: string;
  pingBackScript: string;
  rangeScript: string;
}

export interface ClosingQuestions {
  recruiter: string[];
  hiringManager: string[];
  signalLabels?: string[];
  variantOffset?: number;
}

export interface HrScreenPlaybook {
  generatedAt: string;
  updatedAt: string;
  source: 'deterministic' | 'ai' | 'manual';
  arch: ArchPitch;
  salary: SalaryScript;
  noticePeriodScript: string;
  closingQuestions: ClosingQuestions;
  matchedEvidence: PlaybookEvidenceRef[];
}

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'your', 'will', 'have', 'are', 'our', 'you',
  'about', 'role', 'team', 'work', 'experience', 'using', 'into', 'across', 'over', 'more', 'than',
  'para', 'como', 'mais', 'com', 'uma', 'por', 'que', 'dos', 'das', 'nos', 'nas', 'und', 'der', 'die', 'das',
]);

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();
}

function tokenize(value: string): string[] {
  return normalizeText(value)
    .split(/[^a-z0-9+#.-]+/)
    .filter((token) => token.length >= 2 && !STOP_WORDS.has(token));
}

function evidenceTitle(item: Evidence): string {
  const firstLine = item.text.split(/\r?\n/)[0]?.trim() ?? '';
  return firstLine.replace(/^#+\s*/, '').slice(0, 110) || 'Career proof';
}

function evidenceSnippet(item: Evidence): string {
  const lines = item.text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const body = lines.slice(1).join(' ') || lines[0] || '';
  return body.length > 260 ? `${body.slice(0, 257).trimEnd()}...` : body;
}

const DOMAIN_SIGNAL_GROUPS: readonly [RegExp, RegExp][] = [
  [/\b(ai|llm|openai|agent|agentic|mcp|ollama|rag|prompt|copilot|qwen|claude|codex)\b/i, /\b(ai|llm|openai|agent|agentic|mcp|ollama|rag|qwen|codex|copilot)\b/i],
  [/\b(module federation|micro-?frontend|astro|nuxt|vue|webpack|vite|nginx)\b/i, /\b(module federation|micro-?frontend|astro|nuxt|vue|vite|nginx)\b/i],
  [/\b(react|next\.?js|typescript|node\.?js|full[- ]?stack|bff|openapi|rest)\b/i, /\b(react|next\.?js|typescript|node\.?js|full[- ]?stack|bff|openapi|rest)\b/i],
  [/\b(spam|security|rate limit|waf|auth|oauth|sso|captcha)\b/i, /\b(spam|security|rate limit|waf|auth|oauth|sso|captcha)\b/i],
  [/\b(i18n|locali[sz]ation|multilingual|languages?|locales?)\b/i, /\b(i18n|locali[sz]ation|multilingual|languages?|locales?|21|26)\b/i],
  [/\b(a\/b|experiment|analytics|ga4|gtm|datadog|observability|tracing|metrics)\b/i, /\b(a\/b|experiment|analytics|ga4|gtm|datadog|observability|tracing|metrics)\b/i],
  [/\b(design system|figma|accessibility|ux|ui|offline|async)\b/i, /\b(design system|figma|accessibility|ux|ui|offline|async)\b/i],
  [/\b(lead|staff|cross[- ]?team|roadmap|stakeholder|pm|product)\b/i, /\b(lead|technical lead|roadmap|cross[- ]?team|stakeholder|product|prototype)\b/i],
];

export function rankEvidenceForJob(
  job: Pick<JobApplication, 'company' | 'role' | 'jobDescription' | 'location'>,
  evidence: readonly Evidence[],
  limit = 3,
): PlaybookEvidenceRef[] {
  if (!evidence.length) return [];
  const jdText = `${job.role} ${job.company} ${job.location ?? ''} ${job.jobDescription}`;
  const jdTokens = new Set(tokenize(jdText));

  const scored = evidence.map((item) => {
    const itemTokens = new Set(tokenize(item.text));
    let overlap = 0;
    for (const token of itemTokens) {
      if (jdTokens.has(token)) overlap += 1;
    }

    let domainBoost = 0;
    for (const [jdPattern, evPattern] of DOMAIN_SIGNAL_GROUPS) {
      if (jdPattern.test(jdText) && evPattern.test(item.text)) {
        domainBoost += 4;
      }
    }

    const score = overlap + domainBoost;
    return {
      id: item.id,
      title: evidenceTitle(item),
      snippet: evidenceSnippet(item),
      score,
    };
  });

  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, Math.max(1, limit));
}

function parseMoney(raw?: string): number | null {
  if (!raw) return null;
  const digits = raw.replace(/[^\d]/g, '');
  if (!digits) return null;
  const parsed = Number(digits);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function roundToThousand(value: number): number {
  return Math.round(value / 1000) * 1000;
}

export function buildSalaryScript(
  jobDescription: string,
  profileState: Pick<ProfileState, 'profile'>,
  bufferPct = 10,
): SalaryScript {
  const jdMentionsSalary = /(?:€|EUR|\$|USD|£|GBP)\s*\d{2,3}[.,]?\d{0,3}|\b\d{2,3}k\b/i.test(jobDescription);
  const pref = profileState.profile.salaryPreference;
  const currency = pref?.currency?.trim() || 'EUR';
  const minRaw = parseMoney(pref?.minimum);
  const maxRaw = parseMoney(pref?.maximum);
  const factor = 1 + Math.max(0, bufferPct) / 100;

  const bufferedMin = minRaw ? roundToThousand(minRaw * factor) : null;
  const bufferedMax = maxRaw
    ? roundToThousand(Math.max(maxRaw, (minRaw ?? maxRaw) * factor + 10_000))
    : bufferedMin
      ? bufferedMin + 10_000
      : null;

  const fmt = (amount: number) =>
    currency === 'EUR'
      ? `€${amount.toLocaleString('en-US')}`
      : `${currency} ${amount.toLocaleString('en-US')}`;

  const pingBackScript =
    "As I'm still learning about the full scope and impact of the role, it would really help if you could share the salary range budgeted for this position.";

  const rangeScript =
    bufferedMin && bufferedMax
      ? `Compensation is important to me, though team and product impact matter just as much. Based on my experience and local market benchmarks, I'm targeting a range of ${fmt(bufferedMin)} to ${fmt(bufferedMax)} gross per year, depending on scope and total package.`
      : "Compensation is important to me, though team and product impact matter just as much. Once we align on scope and level, I'm happy to share a market-calibrated range.";

  return {
    jdMentionsSalary,
    bufferedMin,
    bufferedMax,
    currency,
    pingBackScript,
    rangeScript,
  };
}

function detectTopFocusPhrase(job: Pick<JobApplication, 'role' | 'jobDescription'>): string {
  const text = `${job.role} ${job.jobDescription}`;
  if (/\b(agent|agentic|mcp|loop|harness|codex|claude code)\b/i.test(text)) {
    return 'shipping reliable agentic workflows and AI-native engineering systems';
  }
  if (/\b(ai|llm|openai|langchain|vertex|model|rag)\b/i.test(text)) {
    return 'shipping practical AI-powered product workflows from architecture to production';
  }
  if (/\b(design system|figma|accessibility|ux|localization|i18n)\b/i.test(text)) {
    return 'building resilient user interfaces, design systems, and multilingual web products';
  }
  return 'owning end-to-end product features across TypeScript frontend and backend workflows';
}

export function buildClosingQuestions(
  job: Pick<JobApplication, 'company' | 'role' | 'location' | 'jobDescription'>,
  variantOffset = 0,
): ClosingQuestions {
  const tailored = selectTailoredClosingQuestions(job, { count: 3, variantOffset });
  return {
    recruiter: tailored.recruiter,
    hiringManager: tailored.hiringManager,
    signalLabels: tailored.signalLabels,
    variantOffset,
  };
}

export function generateHrScreenPlaybook(
  job: Pick<JobApplication, 'company' | 'role' | 'jobDescription' | 'location'>,
  profileState: Pick<ProfileState, 'profile' | 'evidence'>,
  now = new Date().toISOString(),
  variantOffset = 0,
): HrScreenPlaybook {
  const matchedEvidence = rankEvidenceForJob(job, profileState.evidence, 3);
  const topProof = matchedEvidence[0];
  const secondProof = matchedEvidence[1];

  const targetRoles = profileState.profile.targetRoles?.filter(Boolean) ?? [];
  const roleIdentity = targetRoles[0] || profileState.profile.targetRole || 'Software Engineer';
  const city = profileState.profile.workPreference?.location?.trim() || 'Berlin';
  const focusPhrase = detectTopFocusPhrase(job);
  const cleanRole = cleanRoleTitle(job.role);
  const cleanCompany = cleanCompanyName(job.company);

  const ancestry = `I'm a ${city}-based ${roleIdentity} with 5+ years of experience shipping B2B web platforms, SaaS products, and AI-native workflows in TypeScript, Node.js, React, Vue/Nuxt, and Astro.`;
  const role =
    'On a team, I bridge product, UX, and full-stack architecture — taking ambiguous requirements from discovery to production, driving cross-team alignment, and building disciplined AI-assisted workflows.';
  const conquest = topProof
    ? secondProof
      ? `Most recently, ${topProof.title}: ${topProof.snippet} Alongside that, ${secondProof.title}: ${secondProof.snippet}`
      : `Most recently, ${topProof.title}: ${topProof.snippet}`
    : 'Most recently, I led frontend delivery on a large-scale B2B messaging platform across 20+ languages and built AI-assisted workflows and full-stack TypeScript products end-to-end.';
  const hook = `That's why ${cleanRole} at ${cleanCompany} stood out to me — it sits right at the intersection of ${focusPhrase}, where I can reduce ramp-up time and deliver measurable impact quickly.`;

  const salary = buildSalaryScript(job.jobDescription, profileState, 10);
  const noticePeriodScript =
    profileState.profile.noticePeriod?.trim() ||
    'My current role wraps up on December 31, 2026 due to operational restructuring (confirmed in my reference letter), so I am available to start immediately from January 1, 2027.';

  return {
    generatedAt: now,
    updatedAt: now,
    source: 'deterministic',
    arch: { ancestry, role, conquest, hook },
    salary,
    noticePeriodScript,
    closingQuestions: buildClosingQuestions(job, variantOffset),
    matchedEvidence,
  };
}

export function isHrScreenPlaybook(value: unknown): value is HrScreenPlaybook {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const candidate = value as Record<string, unknown>;
  const arch = candidate.arch as Record<string, unknown> | undefined;
  const salary = candidate.salary as Record<string, unknown> | undefined;
  const questions = candidate.closingQuestions as Record<string, unknown> | undefined;
  return Boolean(
    arch &&
      typeof arch.ancestry === 'string' &&
      typeof arch.role === 'string' &&
      typeof arch.conquest === 'string' &&
      typeof arch.hook === 'string' &&
      salary &&
      typeof salary.pingBackScript === 'string' &&
      typeof salary.rangeScript === 'string' &&
      typeof candidate.noticePeriodScript === 'string' &&
      questions &&
      Array.isArray(questions.recruiter) &&
      Array.isArray(questions.hiringManager),
  );
}
