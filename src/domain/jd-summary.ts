import { detectKnockoutHints, extractJdKeywords } from './application-quality-checks.ts';
import type { JobApplication } from './types.ts';

type SectionKind = 'intro' | 'role' | 'responsibilities' | 'requirements' | 'benefits' | 'noise';

const SECTION_PATTERNS: Array<{ kind: SectionKind; pattern: RegExp }> = [
  { kind: 'noise', pattern: /^(?:equal opportunity|diversity|about our hiring process|recruitment process|interview process|how to apply|gdpr|privacy|datenschutz)\b/i },
  { kind: 'benefits', pattern: /^(?:benefits|what we offer|perks|why join|our offer|what'?s in it for you|was wir bieten|unser angebot)\b/i },
  { kind: 'requirements', pattern: /^(?:qualifications|requirements|what you(?:'ll| will)? bring|what we(?:'re| are) looking for|who you are|about you|your profile|ideal candidate|must[- ]haves?|skills|profil recherch|dein profil|was du mitbringst|anforderungen)\b/i },
  { kind: 'responsibilities', pattern: /^(?:responsibilities|what you(?:'ll| will)? (?:do|build|own|work on)|your (?:role|mission|missions|impact|tasks|day[- ]to[- ]day)|missions?|the role|key tasks|deine aufgaben|aufgaben)\b/i },
  { kind: 'role', pattern: /^(?:about the (?:role|job|position)|about this role|role overview|the opportunity|position overview|über die rolle)\b/i },
  { kind: 'intro', pattern: /^(?:about (?:the )?company|about us|who we are|what we do|our vision|our mission|über uns)\b/i },
];

const INDUSTRY_PATTERNS: Array<{ label: string; pattern: RegExp }> = [
  { label: 'FinTech & Accounting', pattern: /\b(?:fintech|accounting|financial operating system|banking|payments?|wealth|invoicing|treasury|bookkeeping|payroll)\b/i },
  { label: 'AI & Developer Tools', pattern: /\b(?:ai[- ]native|llm|agentic|developer tools?|devtools|api platform|workflow automation|machine learning platform|generative ai)\b/i },
  { label: 'Mobility & Marketplace', pattern: /\b(?:ride[- ]?hailing|mobility|delivery|marketplace|logistics|fleet|scooter|food delivery)\b/i },
  { label: 'HealthTech & Bio', pattern: /\b(?:healthtech|healthcare|medical|clinical|pharmacy|patient|diagnostics|biotech)\b/i },
  { label: 'InsurTech & Regulated Enterprise', pattern: /\b(?:insurance|insurtech|claims|underwriting|regulated|public sector)\b/i },
  { label: 'E-Commerce & Retail', pattern: /\b(?:e-?commerce|retail|merchants?|shopify|online store|adtech|retail media)\b/i },
  { label: 'Industrial & Manufacturing SaaS', pattern: /\b(?:manufacturing|industrial|factory|connected worker|shopfloor|supply chain)\b/i },
  { label: 'Cybersecurity & Cloud', pattern: /\b(?:cybersecurity|infosec|zero[- ]trust|cloud infrastructure|devops|observability)\b/i },
  { label: 'B2B SaaS', pattern: /\b(?:b2b|saas|smes?|enterprise software|software platform|cloud[- ]based)\b/i },
];

const BOILERPLATE_LINE = /\b(?:equal opportunity employer|regardless of race|gender identity|sexual orientation|disability|veteran status|apply now|click apply|all qualified applicants)\b/i;
const MARKETING_HOOK = /^(?:are you|do you|ready to|want to|looking for a|then\s+.+\s+is the right place|join us\b|welcome to\b)/i;
const NON_SALARY_CONTEXT = /\b(?:raised|funding|series [a-e]|valuation|revenue|arr|gmv|budget|stipend|allowance|equipment|home[- ]?office|learning|training|health|mobility|bonus|voucher|meal|perks?)\b/i;

function classifyHeading(line: string): SectionKind | null {
  const clean = line.replace(/^[#*\s]+|[:*\s]+$/g, '').trim();
  if (!clean || clean.length > 70 || /[.!?]$/.test(clean)) return null;
  for (const { kind, pattern } of SECTION_PATTERNS) {
    if (pattern.test(clean)) return kind;
  }
  return null;
}

function cleanBullet(line: string): string {
  return line
    .replace(/^\s*(?:[-*+•●▪]|\d+[.)])\s+/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function isBulletLine(line: string): boolean {
  return /^\s*(?:[-*+•●▪]|\d+[.)])\s+/.test(line);
}

function joinLinesWithSentenceBreaks(lines: string[]): string {
  return lines
    .map((line) => {
      const trimmed = line.trim();
      if (!trimmed) return '';
      // Avoid fusing short unpunctuated subheadings ("Our vision") into the next sentence
      if (trimmed.length <= 45 && !/[.!?:,;]$/.test(trimmed)) return '';
      return /[.!?]$/.test(trimmed) ? trimmed : `${trimmed}.`;
    })
    .filter(Boolean)
    .join(' ');
}

function splitSentences(text: string): string[] {
  return text
    .replace(/\s+/g, ' ')
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 25 && !BOILERPLATE_LINE.test(s));
}

function pickBullets(lines: string[], maxCount: number): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const raw of lines) {
    const cleaned = cleanBullet(raw);
    if (cleaned.length < 18 || BOILERPLATE_LINE.test(cleaned)) continue;
    const key = cleaned.toLowerCase().slice(0, 60);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(cleaned.length > 220 ? `${cleaned.slice(0, 217).trimEnd()}…` : cleaned);
    if (out.length >= maxCount) break;
  }
  return out;
}

function detectIndustries(jd: string): string[] {
  const matched: string[] = [];
  for (const { label, pattern } of INDUSTRY_PATTERNS) {
    if (pattern.test(jd)) matched.push(label);
    if (matched.length >= 2) break;
  }
  return matched;
}

function extractCompanyScaleSignals(jd: string): string[] {
  const signals: string[] = [];
  const founded = jd.match(/\bfounded in (?:19|20)\d{2}\b/i);
  if (founded) signals.push(founded[0]);
  const teamSize = jd.match(/\b(?:approximately\s+|over\s+|more than\s+)?\d[\d,.]*\+?\s+(?:colleagues|employees|team members|people|engineers)\b/i);
  if (teamSize) signals.push(teamSize[0]);
  const customers = jd.match(/\b(?:over\s+|more than\s+)?\d[\d,.]*[kKmM]?\+?\s+(?:customers|clients|companies|smes?|businesses|users|firms|countries|markets)\b/i);
  if (customers) signals.push(customers[0]);
  const funding = jd.match(/\b(?:raised\s+)?(?:€|\$|USD|EUR)\s*\d[\d.,]*\s*(?:M|B|million|billion)\b|\bSeries\s+[A-E]\b/i);
  if (funding) signals.push(funding[0]);
  return [...new Set(signals)].slice(0, 3);
}

function extractRealSalary(jd: string): string | null {
  const lines = jd.split(/\r?\n/);
  const salaryRegex = /(?:€|EUR|USD|\$|£)\s*(\d{2,3}(?:[.,]\d{3})+|\d{2,3}\s*[kK])(?:\s*[–—-]\s*(?:€|EUR|USD|\$|£)?\s*(\d{2,3}(?:[.,]\d{3})+|\d{2,3}\s*[kK]))?(?!\s*(?:M|B|million|billion|mrd)\b)|(\d{2,3}\s*[kK])\s*[–—-]\s*(\d{2,3}\s*[kK])\s*(?:€|EUR|USD|\$|£)/;

  for (const line of lines) {
    if (NON_SALARY_CONTEXT.test(line)) continue;
    const match = line.match(salaryRegex);
    if (match) return match[0].trim();
  }
  return null;
}

function extractLogistics(job: Pick<JobApplication, 'location' | 'jobDescription'>): string[] {
  const jd = job.jobDescription;
  const items: string[] = [];

  if (job.location?.trim()) {
    items.push(`Location: ${job.location.trim()}`);
  } else {
    const modeMatch = jd.match(/\b(?:fully remote|remote|hybrid|on[- ]site)\b[^.!?\n]{0,80}/i);
    if (modeMatch) items.push(`Work setup: ${modeMatch[0].trim()}`);
  }

  const langMatch = jd.match(/[^.!?\n]*\b(?:german|deutsch|english|french)\b[^.!?\n]*\b(?:[ABC][12]|fluent|native|business[- ]fluent|proficiency|fließend|verhandlungssicher)\b[^.!?\n]*/i);
  if (langMatch) {
    const clean = langMatch[0].replace(/\s+/g, ' ').trim();
    items.push(`Languages: ${clean.length > 160 ? `${clean.slice(0, 157)}…` : clean}`);
  }

  const travelMatch = jd.match(/[^.!?\n]*\b(?:travel|reisen|reisebereitschaft)\b[^.!?\n]*/i);
  if (travelMatch && !items.some((i) => i.includes(travelMatch[0].trim().slice(0, 30)))) {
    const clean = travelMatch[0].replace(/\s+/g, ' ').trim();
    items.push(`Travel: ${clean.length > 140 ? `${clean.slice(0, 137)}…` : clean}`);
  }

  const salary = extractRealSalary(jd);
  if (salary) {
    items.push(`Compensation mentioned: ${salary}`);
  }

  const knockouts = detectKnockoutHints(job);
  for (const hint of knockouts) {
    if (!items.some((item) => item.toLowerCase().includes(hint.toLowerCase().slice(0, 14)))) {
      items.push(`Watchout: ${hint}`);
    }
  }

  return items.slice(0, 5);
}

export function summarizeJobDescriptionDeterministic(
  job: Pick<JobApplication, 'company' | 'role' | 'location' | 'jobDescription'>,
): string {
  const rawLines = job.jobDescription
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const buckets: Record<SectionKind, string[]> = {
    intro: [],
    role: [],
    responsibilities: [],
    requirements: [],
    benefits: [],
    noise: [],
  };

  let current: SectionKind = 'intro';
  for (const line of rawLines) {
    const heading = classifyHeading(line);
    if (heading) {
      current = heading;
      continue;
    }
    buckets[current].push(line);
  }

  if (!buckets.responsibilities.length || !buckets.requirements.length) {
    const looseBullets = [...buckets.intro, ...buckets.role].filter(isBulletLine);
    for (const line of looseBullets) {
      const lower = line.toLowerCase();
      const looksLikeReq = /\b(?:years?|experience|proficient|strong|degree|familiar|knowledge|fluent|skills?|background|track record)\b/.test(lower);
      if (looksLikeReq && !buckets.requirements.length) {
        buckets.requirements.push(line);
      } else if (!looksLikeReq && !buckets.responsibilities.length) {
        buckets.responsibilities.push(line);
      }
    }
  }

  const pickDeclarative = (lines: string[], count: number) => {
    const nonBullets = lines.filter((line) => !isBulletLine(line));
    const sentences = splitSentences(joinLinesWithSentenceBreaks(nonBullets));
    const declarative = sentences.filter((s) => !s.endsWith('?') && !MARKETING_HOOK.test(s));
    return (declarative.length ? declarative : sentences).slice(0, count);
  };

  const industries = detectIndustries(job.jobDescription);
  const scaleSignals = extractCompanyScaleSignals(job.jobDescription);
  const companySentences = pickDeclarative(buckets.intro, 2);
  const roleSentences = pickDeclarative(buckets.role, 2);

  const responsibilities = pickBullets(buckets.responsibilities, 5);
  const requirements = pickBullets(buckets.requirements, 5);
  const stackKeywords = extractJdKeywords(job.jobDescription, 10);
  const logistics = extractLogistics(job);

  const sections: string[] = [];

  // 1. Company & Industry
  const companyMeta = [
    job.company?.trim(),
    industries.length ? industries.join(' · ') : '',
    scaleSignals.length ? scaleSignals.join(', ') : '',
  ].filter(Boolean).join(' — ');
  const companyLines = [
    ...(companyMeta ? [`• ${companyMeta}`] : []),
    ...companySentences,
  ];
  if (companyLines.length) {
    sections.push(`Company & Industry\n${companyLines.join('\n')}`);
  }

  // 2. Role Overview
  if (roleSentences.length) {
    sections.push(`Overview\n${roleSentences.join(' ')}`);
  }

  // 3. Core responsibilities
  if (responsibilities.length) {
    sections.push(`Core responsibilities\n${responsibilities.map((item) => `• ${item}`).join('\n')}`);
  }

  // 4. Must-have skills & requirements
  if (requirements.length || stackKeywords.length) {
    const reqLines = [
      ...(stackKeywords.length ? [`• Stack & keywords: ${stackKeywords.join(', ')}`] : []),
      ...requirements.map((item) => `• ${item}`),
    ];
    sections.push(`Must-have skills & requirements\n${reqLines.join('\n')}`);
  }

  // 5. Logistics & watchouts
  if (logistics.length) {
    sections.push(`Logistics & watchouts\n${logistics.map((item) => `• ${item}`).join('\n')}`);
  }

  if (!sections.length) {
    const fallback = splitSentences(job.jobDescription).slice(0, 4);
    return `Overview\n${fallback.join(' ')}`;
  }

  return sections.join('\n\n');
}
