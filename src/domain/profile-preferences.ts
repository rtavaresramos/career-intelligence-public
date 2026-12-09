import { parseDeclaredSalaryFloor, parseSalaryInfo, SALARY_CURRENCIES, type JobModality, type SalaryPeriod } from './preference-features.ts';
import type { Profile } from './profile.ts';

export const WORK_MODALITIES = [
  ['remoto', 'Remote'],
  ['hibrido', 'Hybrid'],
  ['presencial', 'On-site'],
] as const;

export const SALARY_PERIODS = [
  ['year', 'Per year'],
  ['month', 'Per month'],
  ['hour', 'Per hour'],
] as const;

export { SALARY_CURRENCIES };
const currencyNames = new Intl.DisplayNames('en', { type: 'currency' });

export interface WorkPreference {
  location: string;
  modalities: JobModality[];
}

export interface SalaryPreference {
  minimum: string;
  maximum: string;
  currency: string;
  period: SalaryPeriod | '';
}

export type ProfilePreferences = Partial<Pick<Profile, 'salaryRange' | 'locationFilter' | 'workPreference' | 'salaryPreference'>>;

const MARKET_CURRENCIES: ReadonlyArray<readonly [string, RegExp]> = [
  ['EUR', /\b(?:berlim|berlin|alemanha|germany|deutschland|portugal|espanha|spain|franca|france|italia|italy|irlanda|ireland|paises baixos|netherlands|austria|belgica|belgium|finlandia|finland|grecia|greece)\b/],
  ['BRL', /\b(?:brasil|brazil|sao paulo|rio de janeiro|brasilia|belo horizonte|curitiba|recife)\b/],
  ['GBP', /\b(?:london|londres|reino unido|united kingdom|england|inglaterra)\b/],
  ['USD', /\b(?:new york|nova york|estados unidos|united states|usa)\b/],
  ['CAD', /\b(?:canada|toronto|vancouver)\b/],
  ['CHF', /\b(?:suica|switzerland|zurich)\b/],
  ['AUD', /\b(?:australia|sydney|melbourne)\b/],
  ['JPY', /\b(?:japao|japan|tokyo|toquio)\b/],
  ['INR', /\b(?:india|mumbai|bengaluru)\b/],
];

function recognizedCurrencies(text: string): string[] {
  const normalized = text.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '');
  return MARKET_CURRENCIES.filter(([, pattern]) => pattern.test(normalized)).map(([currency]) => currency);
}

export function suggestSalaryCurrencies(location: string, background: string) {
  const local = recognizedCurrencies(location);
  const prior = recognizedCurrencies(background);
  return {
    suggested: local.length === 1 ? local[0] : (local.length === 0 && prior.length === 1 ? prior[0] : ''),
    options: [...new Set([...local, ...prior])],
  };
}

export function readLegacyWork(value: string): WorkPreference {
  const phrases: Record<JobModality, RegExp> = {
    remoto: /\b(?:remot[oa]|remote|home[ -]?office)\b/gi,
    hibrido: /\b(?:h[ií]brid[oa]|hybrid)\b/gi,
    presencial: /\b(?:presencial|on[ -]?site)\b/gi,
  };
  const remainder = value.replace(/\b(?:h[ií]brid[oa]|hybrid|presencial|on[ -]?site|remot[oa]|remote|home[ -]?office)\b/gi, '');
  const location = remainder.replace(/^[\s,;/|–-]+|[\s,;/|–-]+$/g, '')
    .replace(/(?:^\s*(?:ou|e|em|in)\s+|\s+(?:ou|e|em|in)\s*$)/gi, '')
    .replace(/^[\s,;/|–-]+|[\s,;/|–-]+$/g, '');
  const modalities = WORK_MODALITIES.filter(([mode]) => value.search(phrases[mode]) >= 0).map(([mode]) => mode);
  return { location: /^(?:ou|e|em|in)$/i.test(location) ? '' : location, modalities };
}

export function readLegacySalary(value: string): SalaryPreference {
  // Make a clearly written amount editable while leaving the original declaration in storage until changed.
  const localized = value.replace(/\b(\d+(?:[.,]\d+)?)\s+mil\s+(euros?|rea(?:is|l))\b/i, (_, value, currency) =>
    `${/^euro/i.test(currency) ? 'EUR' : 'BRL'} ${value}k`);
  const { min, max, currency, period } = parseSalaryInfo(localized.replace(/\b(\d+(?:[.,]\d+)*)\s+(euros?|rea(?:is|l))\b/i, (_, amount, code) =>
    `${/^euro/i.test(code) ? 'EUR' : 'BRL'} ${amount}`));
  return {
    minimum: min === null ? '' : String(min),
    maximum: max === null || max === min ? '' : String(max),
    currency: currency ?? '',
    period: period ?? '',
  };
}

export function currencyLabel(code: string) {
  return `${code} · ${currencyNames.of(code)}`;
}

function salaryAmount(value: string): number | null {
  if (!/^\d{1,12}(?:[.,]\d{1,2})?$/.test(value)) return null;
  const amount = Number(value.replace(',', '.'));
  return amount > 0 ? amount : null;
}

export function profileSalaryError(profile: ProfilePreferences): string | null {
  const salary = profile.salaryPreference;
  if (!salary || (!salary.minimum && !salary.maximum)) return null;
  const min = salaryAmount(salary.minimum);
  const max = salaryAmount(salary.maximum);
  if (!min || (salary.maximum && !max)) return 'Informe valores positivos, sem separador de milhares.';
  if (max !== null && max < min) return 'The maximum value must be equal to or greater than the minimum.';
  if (!SALARY_CURRENCIES.includes(salary.currency) || !SALARY_PERIODS.some(([period]) => period === salary.period)) {
    return 'Selecione uma moeda e uma periodicidade para salvar a faixa.';
  }
  return null;
}

export function profileSalaryFloor(profile?: ProfilePreferences): ReturnType<typeof parseDeclaredSalaryFloor> {
  const salary = profile?.salaryPreference;
  if (!salary) return parseDeclaredSalaryFloor(profile?.salaryRange ?? '');
  const amount = salaryAmount(salary.minimum);
  if (profileSalaryError(profile ?? {}) || !amount) return { amount: null, currency: null, period: null };
  return { amount, currency: salary.currency, period: salary.period || null };
}

export function formatProfileSalary(profile: ProfilePreferences): string {
  if (!profile.salaryPreference) return profile.salaryRange ?? '';
  const { amount, currency, period } = profileSalaryFloor(profile);
  if (amount === null || !currency || !period) return '';
  const max = salaryAmount(profile.salaryPreference.maximum);
  const format = new Intl.NumberFormat('en', { style: 'currency', currency });
  const range = max !== null && max !== amount ? `${format.format(amount)} to ${format.format(max)}` : format.format(amount);
  return `${range} ${SALARY_PERIODS.find(([key]) => key === period)?.[1].toLowerCase()}`;
}

export function formatProfileWork(profile: ProfilePreferences): string {
  const work = profile.workPreference;
  if (!work) return profile.locationFilter ?? '';
  const labels = WORK_MODALITIES.filter(([mode]) => work.modalities.includes(mode)).map(([, label]) => label);
  return [work.location, labels.join(' or ')].filter(Boolean).join(' · ');
}

export function formatProfilePreferences(profile: ProfilePreferences): string {
  return [formatProfileWork(profile), formatProfileSalary(profile)].filter(Boolean).join(' · ');
}
