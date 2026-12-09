import { normalizeSearchText, type JobApplication } from './types.ts';

export const SALARY_CURRENCIES = Intl.supportedValuesOf('currency');
const salaryCurrencies = new Set(SALARY_CURRENCIES);

export type JobModality = 'remoto' | 'hibrido' | 'presencial';
export type JobSeniority = 'junior' | 'pleno' | 'senior' | 'staff_principal' | 'lideranca';
export type SalaryPeriod = 'hour' | 'month' | 'year';
export type PreferenceDimension = 'stack' | 'modality' | 'seniority';

export interface JobPreferenceFeatures {
  stacks: string[];
  modality: JobModality | null;
  seniority: JobSeniority | null;
  salaryMin: number | null;
  salaryMax: number | null;
  salaryCurrency: string | null;
  salaryPeriod?: SalaryPeriod | null;
}

const MODALITY_LABELS: Record<JobModality, string> = {
  remoto: 'Remote',
  hibrido: 'Hybrid',
  presencial: 'On-site',
};

const SENIORITY_LABELS: Record<JobSeniority, string> = {
  junior: 'Junior',
  pleno: 'Mid-level',
  senior: 'Senior',
  staff_principal: 'Staff / Principal',
  lideranca: 'Leadership / Management',
};

const STACK_PATTERNS: ReadonlyArray<readonly [string, string, RegExp]> = [
  ['typescript', 'TypeScript', /\btypescript\b/i],
  ['react', 'React', /\breact(?:\.js|js)?\b/i],
  ['node', 'Node.js', /\bnode(?:\.js|js)?\b/i],
  ['python', 'Python', /\bpython\b/i],
  ['java', 'Java', /\bjava\b(?!script)/i],
  ['go', 'Go', /\b(?:golang|go\s+engineer|go\s+developer)\b/i],
  ['rust', 'Rust', /\brust\b/i],
  ['php', 'PHP', /\bphp\b/i],
  ['ruby', 'Ruby', /\bruby(?:\s+on\s+rails)?\b/i],
  ['dotnet', '.NET / C#', /\b(?:\.net|c#|csharp)\b/i],
  ['vue', 'Vue', /\bvue(?:\.js|js)?\b/i],
  ['angular', 'Angular', /\bangular\b/i],
  ['sql', 'SQL', /\b(?:sql|postgresql|postgres|mysql|sqlite)\b/i],
  ['graphql', 'GraphQL', /\bgraphql\b/i],
  ['aws', 'AWS', /\baws\b/i],
  ['kubernetes', 'Kubernetes', /\b(?:kubernetes|k8s)\b/i],
  ['tailwind', 'Tailwind CSS', /\btailwind\b/i],
  ['nextjs', 'Next.js', /\bnext(?:\.js|js)\b/i],
  ['figma', 'Figma', /\bfigma\b/i],
];

const STACK_LABEL_MAP = new Map(STACK_PATTERNS.map(([id, label]) => [id, label]));

function detectCurrency(raw: string): string | null {
  if (/r\$|brl\b/i.test(raw)) return 'BRL';
  if (/€|eur\b/i.test(raw)) return 'EUR';
  if (/us\$|usd\b/i.test(raw)) return 'USD';
  if (/£|gbp\b/i.test(raw)) return 'GBP';
  return salaryCurrencies.has(raw) ? raw : null;
}

function parseNumericToken(token: string): number | null {
  const cleaned = token.trim().toLowerCase();
  const hasK = cleaned.endsWith('k');
  const numericPart = (hasK ? cleaned.slice(0, -1) : cleaned).replace(/[.,]+$/, '');
  let normalized = numericPart;

  if (/^\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?$/.test(numericPart)) {
    normalized = numericPart.replace(/\./g, '').replace(',', '.');
  } else if (/^\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?$/.test(numericPart)) {
    normalized = numericPart.replace(/,/g, '');
  } else {
    normalized = numericPart.replace(',', '.');
  }

  const parsed = Number.parseFloat(normalized);
  if (!Number.isFinite(parsed) || parsed <= 0) return null;
  return Math.round(hasK ? parsed * 1_000 : parsed);
}

function detectSalaryPeriod(text: string): SalaryPeriod | null {
  const normalized = normalizeSearchText(text);
  const periods = [
    ['hour', /(?:[/]|por |per )horas?\b|(?:[/]|per )h(?:r|our)?\b|\bhourly\b/],
    ['month', /(?:[/]|por |ao )mes\b|(?:[/]|per )month\b|\b(?:mensal|monthly)\b/],
    ['year', /(?:[/]|por |ao )ano\b|(?:[/]|per )year\b|(?:[/]|per )yr\b|\b(?:anual|annual|annually|yearly|per annum|p\.?\s*a\.?|brutto)\b/],
  ] as const;
  const detected = periods.filter(([, pattern]) => pattern.test(normalized));
  return detected.length === 1 ? detected[0][0] : null;
}

function salaryPeriodNear(text: string, start: number, end: number): SalaryPeriod | null {
  const before = text.slice(0, start).split(/[.!?;\n]/).at(-1) ?? '';
  const after = text.slice(end).split(/[.!?;\n]/)[0] ?? '';
  return detectSalaryPeriod(before + ' ' + after);
}

export function parseSalaryInfo(text: string): {
  min: number | null;
  max: number | null;
  currency: string | null;
  period: SalaryPeriod | null;
} {
  if (!text.trim()) return { min: null, max: null, currency: null, period: null };

  const nonSalaryContext = /\b(?:raised|funding|series [a-e]|valuation|revenue|arr|gmv|budget|stipend|allowance|equipment|home[- ]?office|learning|training|health|mobility|voucher|meal|perks?)\b/i;
  const matchPattern =
    /(R\$|US\$|\b[A-Za-z]{3}\b|€|£|\$)\s*(\d[\d.,]*k?)(?!\s*(?:M|B|million|billion|mrd)\b)(?:\s*(?:-|–|—|a|to|até)\s*(R\$|US\$|\b[A-Za-z]{3}\b|€|£|\$)?\s*(\d[\d.,]*k?)(?!\s*(?:M|B|million|billion|mrd)\b))?/gi;
  const matches = [...text.matchAll(matchPattern)]
    .filter((match) => {
      if (!(detectCurrency(match[1]) || match[1] === '$')) return false;
      const lineStart = text.lastIndexOf('\n', match.index) + 1;
      const lineEnd = text.indexOf('\n', match.index);
      const line = text.slice(lineStart, lineEnd === -1 ? text.length : lineEnd);
      return !nonSalaryContext.test(line);
    });
  for (const match of matches) {
    const currency = detectCurrency(match[1]);
    const comparable = matches.length === 1 && (!match[3] || detectCurrency(match[3]) === currency);
    const first = parseNumericToken(match[2]);
    const second = match[4] ? parseNumericToken(match[4]) : null;
    if (first !== null) {
      const min = second !== null ? Math.min(first, second) : first;
      const max = second !== null ? Math.max(first, second) : first;
      return { min, max, currency, period: comparable ? salaryPeriodNear(text, match.index, match.index + match[0].length) : null };
    }
  }

  const labeledPattern =
    /(?:sal[aá]rio|remunera[çc][aã]o|faixa|compensa[çc][aã]o|salary|compensation)[^0-9]{0,24}(\d[\d.,]*k?)(?:\s*(?:-|–|—|a|to|até)\s*(\d[\d.,]*k?))?/i;
  const labeled = text.match(labeledPattern);
  if (labeled) {
    const first = parseNumericToken(labeled[1]);
    const second = labeled[2] ? parseNumericToken(labeled[2]) : null;
    if (first !== null && first >= 500) {
      const min = second !== null ? Math.min(first, second) : first;
      const max = second !== null ? Math.max(first, second) : first;
      return { min, max, currency: detectCurrency(labeled[0]), period: salaryPeriodNear(text, labeled.index ?? 0, (labeled.index ?? 0) + labeled[0].length) };
    }
  }

  return { min: null, max: null, currency: null, period: null };
}

export function parseDeclaredSalaryFloor(salaryRange: string): {
  amount: number | null;
  currency: string | null;
  period: SalaryPeriod | null;
} {
  const trimmed = salaryRange.trim();
  const { min, currency, period } = parseSalaryInfo(trimmed);
  return { amount: min, currency, period };
}

export function extractJobFeatures(
  job: Pick<JobApplication, 'role' | 'jobDescription' | 'location'>,
): JobPreferenceFeatures {
  const combined = `${job.role}\n${job.location ?? ''}\n${job.jobDescription}`;
  const normalized = normalizeSearchText(combined);
  const roleNormalized = normalizeSearchText(job.role);

  const stacks = STACK_PATTERNS.filter(([, , regex]) => regex.test(combined)).map(([id]) => id);

  let modality: JobModality | null = null;
  if (/\b(?:presencial|on-?site|onsite|in-?office)\b/.test(normalized)) {
    modality = 'presencial';
  } else if (/\b(?:hibrido|hybrid)\b/.test(normalized)) {
    modality = 'hibrido';
  } else if (/\b(?:remoto|remote|home\s*office)\b/.test(normalized)) {
    modality = 'remoto';
  }

  let seniority: JobSeniority | null = null;
  if (/\b(?:manager|head|director|diretor|gerente|vp|cto|engineering\s+manager|lead)\b/.test(roleNormalized)) {
    seniority = 'lideranca';
  } else if (/\b(?:staff|principal|distinguished|architect|especialista)\b/.test(roleNormalized)) {
    seniority = 'staff_principal';
  } else if (/\b(?:senior|sr\.?|sênior)\b/.test(roleNormalized)) {
    seniority = 'senior';
  } else if (/\b(?:junior|jr\.?|estagio|intern|trainee|entry[\s-]level)\b/.test(roleNormalized)) {
    seniority = 'junior';
  } else if (/\b(?:pleno|mid[\s-]level)\b/.test(roleNormalized)) {
    seniority = 'pleno';
  }

  const salary = parseSalaryInfo(job.jobDescription);
  return {
    stacks,
    modality,
    seniority,
    salaryMin: salary.min,
    salaryMax: salary.max,
    salaryCurrency: salary.currency,
    salaryPeriod: salary.period,
  };
}

export function formatFeatureLabel(dimension: PreferenceDimension, value: string): string {
  if (dimension === 'modality') return MODALITY_LABELS[value as JobModality] ?? value;
  if (dimension === 'seniority') return SENIORITY_LABELS[value as JobSeniority] ?? value;
  return STACK_LABEL_MAP.get(value) ?? value;
}
