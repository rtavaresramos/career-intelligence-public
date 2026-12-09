import { containsDirectContact, normalize, type TextLine } from './normalizer.ts';
import type { ChecklistItem, DocumentKind } from './schema.ts';

export const PLACEHOLDER_PATTERN = /\[(?:empresa|company|nome|name|cargo|role|vaga|position|data|date)\]|\{\{[^{}\n]{1,60}\}\}|\b(?:TODO|TBD|Lorem ipsum)\b/i;

const ADDRESSED_PATTERNS: RegExp[] = [
  /(?<![\p{L}\p{N}_])(?:[àa]\s+(?:equipe(?:\s+(?:da|de|do))?|empresa|time(?:\s+(?:da|de|do))?)|prezad[oa]s?\s+(?:da|de|do))\s+([^,\n.!?:;]+)/iu,
  /(?<!\b(?:current|previous|former|prior|past|last|my|recent)\s+)\b(?:vaga\s+n[ao]|oportunidade\s+n[ao]|candidatura\s+(?:para\s+a|n[ao])|trabalhar\s+n[ao]|contribuir\s+(?:com\s+a|n[ao]|para\s+a)|role\s+at|position\s+at|opportunity\s+at|join(?:ing)?(?:\s+the\s+team\s+at)?|apply(?:ing)?\s+to)\s+([A-ZÀ-Ý][\p{L}\p{N}&-]*(?:\.[\p{L}\p{N}]+)*(?:\s+(?:[A-ZÀ-Ý][\p{L}\p{N}&-]*(?:\.[\p{L}\p{N}]+)*|&)){0,3})/u,
];

const ENGLISH_SALUTATION = /^dear\s+(?:the\s+)?(?:(?<explicitTeam>(?:hiring|recruiting|recruitment)\s+team\s+at)\s+)?(?<addressee>[^,\n.!?:;]+)/iu;

const GENERIC_ADDRESSEES = new Set([
  'equipe',
  'time',
  'empresa',
  'recrutamento',
  'rh',
  'selecao',
  'engenharia',
  'produto',
  'tecnologia',
  'hiring manager',
  'hiring team',
  'recruiter',
  'recruiters',
  'recruitment team',
  'recruiting manager',
  'recruiting team',
  'team',
  'sir',
  'madam',
  'sir or madam',
  'vossa empresa',
  'sua empresa',
]);

const LEGAL_SUFFIX = / (?:ltda|inc|llc|corp|corporation|gmbh|eireli|me|s a|sa)$/u;

export interface PlaceholderHit {
  token: string;
  excerpt: string;
}

export interface CompanyMention {
  company: string;
  normalized: string;
  excerpt: string;
}

function safeExcerpt(line: string) {
  return containsDirectContact(line) ? '[trecho omitido por conter dado de contato]' : line.slice(0, 200);
}

function cleanCompanyName(raw: string) {
  const trimmed = raw.trim().replace(/^[\s"'“”]+|[\s"'“”.,;:!?-]+$/g, '');
  if (!trimmed) return '';
  if (PLACEHOLDER_PATTERN.test(trimmed)) return '';
  const norm = normalize(trimmed).replace(/\s+/g, ' ').trim();
  if (norm.length < 2 || GENERIC_ADDRESSEES.has(norm)) return '';
  return trimmed;
}

function companyFromEnglishSalutation(text: string) {
  const groups = text.match(ENGLISH_SALUTATION)?.groups;
  if (!groups) return '';
  const addressee = cleanCompanyName(groups.addressee);
  return groups.explicitTeam ? addressee : addressee.replace(/\s+team$/iu, '');
}

function canonicalCompany(name: string) {
  return normalize(name)
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .replace(LEGAL_SUFFIX, '');
}

export function companiesMatch(mentioned: string, target: string) {
  const a = canonicalCompany(mentioned);
  const b = canonicalCompany(target);
  return !a || !b || a === b;
}

export function findPlaceholders(lines: TextLine[]): PlaceholderHit[] {
  const hits: PlaceholderHit[] = [];
  for (const { text } of lines) {
    const match = text.match(PLACEHOLDER_PATTERN);
    if (!match) continue;
    hits.push({ token: match[0], excerpt: safeExcerpt(text) });
    if (hits.length >= 3) break;
  }
  return hits;
}

export function findCompanyMentions(lines: TextLine[]): CompanyMention[] {
  const mentions: CompanyMention[] = [];
  const seen = new Set<string>();
  for (const { text } of lines) {
    const recognizedCompanies = [
      companyFromEnglishSalutation(text),
      ...ADDRESSED_PATTERNS.map(pattern => cleanCompanyName(text.match(pattern)?.[1] ?? '')),
    ];
    for (const company of recognizedCompanies) {
      if (!company) continue;
      const normalized = canonicalCompany(company);
      if (!normalized || seen.has(normalized)) continue;
      seen.add(normalized);
      mentions.push({ company, normalized, excerpt: safeExcerpt(text) });
    }
  }
  return mentions;
}

export function evaluateDocumentHygieneIssues(lines: TextLine[], targetCompany?: string) {
  const placeholders = findPlaceholders(lines);
  const mentions = findCompanyMentions(lines);
  const target = targetCompany?.trim() ?? '';
  const mismatched = target ? mentions.filter(entry => !companiesMatch(entry.company, target)) : [];
  const evidence = [
    ...placeholders.map(item => item.excerpt),
    ...mismatched.map(item => item.excerpt),
  ].slice(0, 3);
  return {
    ok: placeholders.length === 0 && mismatched.length === 0,
    placeholders,
    mentions,
    mismatched,
    evidence,
  };
}

export interface CrossCheckResult {
  status: 'pass' | 'review';
  item: ChecklistItem;
  penalizeDocs: DocumentKind[];
}

export function evaluateCrossCheck(params: {
  cvLines: TextLine[];
  letterLines: TextLine[];
  targetCompany?: string;
}): CrossCheckResult {
  const target = params.targetCompany?.trim() ?? '';
  const cvPlaceholders = findPlaceholders(params.cvLines);
  const letterPlaceholders = findPlaceholders(params.letterLines);
  const cvMentions = findCompanyMentions(params.cvLines);
  const letterMentions = findCompanyMentions(params.letterLines);

  const evidence: { source: DocumentKind; excerpt: string }[] = [];
  const reasons: string[] = [];
  const penalize = new Set<DocumentKind>();

  if (cvPlaceholders.length > 0 || letterPlaceholders.length > 0) {
    reasons.push('Pending placeholder markers found between resume and cover letter');
    for (const hit of cvPlaceholders) {
      evidence.push({ source: 'cv', excerpt: hit.excerpt });
      penalize.add('cv');
    }
    for (const hit of letterPlaceholders) {
      evidence.push({ source: 'letter', excerpt: hit.excerpt });
      penalize.add('letter');
    }
  }

  if (target) {
    const cvMismatch = cvMentions.filter(entry => !companiesMatch(entry.company, target));
    const letterMismatch = letterMentions.filter(entry => !companiesMatch(entry.company, target));
    if (cvMismatch.length > 0 || letterMismatch.length > 0) {
      reasons.push(`Cited company differs from target job (${target})`);
      for (const hit of cvMismatch) {
        evidence.push({ source: 'cv', excerpt: hit.excerpt });
        penalize.add('cv');
      }
      for (const hit of letterMismatch) {
        evidence.push({ source: 'letter', excerpt: hit.excerpt });
        penalize.add('letter');
      }
    }
  }

  if (cvMentions.length > 0 && letterMentions.length > 0) {
    const hasCompatiblePair = cvMentions.some(cvItem => letterMentions.some(letterItem => companiesMatch(cvItem.company, letterItem.company)));
    if (!hasCompatiblePair) {
      reasons.push(`Resume (${cvMentions[0].company}) and cover letter (${letterMentions[0].company}) cite different companies`);
      evidence.push({ source: 'cv', excerpt: cvMentions[0].excerpt });
      evidence.push({ source: 'letter', excerpt: letterMentions[0].excerpt });
      penalize.add('cv');
      penalize.add('letter');
    }
  }

  const uniqueEvidence = evidence.filter((entry, index, list) =>
    list.findIndex(other => other.source === entry.source && other.excerpt === entry.excerpt) === index,
  ).slice(0, 6);

  if (reasons.length === 0) {
    return {
      status: 'pass',
      penalizeDocs: [],
      item: {
        id: 'hygiene_cross_check',
        dimension: 'hygiene_consistency',
        status: 'pass',
        observed: 'Resume and cover letter consistent with each other and the target company',
        threshold: 'Consistent company across resume, cover letter, and job, without pending markers',
        evidence: [],
        remediation: null,
      },
    };
  }

  return {
    status: 'review',
    penalizeDocs: [...penalize],
    item: {
      id: 'hygiene_cross_check',
      dimension: 'hygiene_consistency',
      status: 'review',
      observed: reasons.join('; '),
      threshold: 'Consistent company across resume, cover letter, and job, without pending markers',
      evidence: uniqueEvidence,
      remediation: 'Review the flagged excerpts to align the company name across resume, cover letter, and job and remove pending markers.',
    },
  };
}
