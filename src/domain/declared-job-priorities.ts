import { jobTitleForms } from './job-title-catalog.ts';
import type { WorkPreference } from './profile-preferences.ts';
import type { JobModality } from './preference-features.ts';
import type { JobApplication } from './types.ts';

const ROLE_WORDS: Record<string, string> = {
  analise: 'analyst',
  analista: 'analyst',
  dados: 'data',
  designer: 'design',
  desenvolvedor: 'engineer',
  desenvolvedora: 'engineer',
  desenvolvimento: 'engineer',
  developer: 'engineer',
  engenharia: 'engineer',
  engenheiro: 'engineer',
  engenheira: 'engineer',
  gestao: 'manager',
  gerente: 'manager',
  management: 'manager',
  produto: 'product',
};

const ROLE_FILLER = new Set(['a', 'and', 'da', 'de', 'do', 'e', 'em', 'i', 'ii', 'iii', 'jr',
  'junior', 'pleno', 'principal', 'senior', 'sr', 'staff']);

function normalized(value: string) {
  return value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
}

function roleWords(value: string) {
  return normalized(value)
    .replace(/\b(front|back|full)[\s-]+(end|stack)\b/g, '$1$2')
    .replace(/\bartificial[\s-]+intelligence\b/g, 'ai')
    .replace(/\binteligencia[\s-]+artificial\b/g, 'ai')
    .replace(/\bmachine[\s-]+learning\b/g, 'ml')
    .match(/[\p{L}\p{N}]+/gu)
    ?.filter((word) => !ROLE_FILLER.has(word))
    .map((word) => Object.hasOwn(ROLE_WORDS, word) ? ROLE_WORDS[word] : word) ?? [];
}

export function matchesDesiredPosition(jobRole: string, desired: readonly string[]): boolean {
  const words = new Set(roleWords(jobRole));
  return desired.some((position) => jobTitleForms(position).some((form) => {
    const required = roleWords(form);
    return required.length > 0 && required.every((word) => words.has(word));
  }));
}

const MODALITIES: ReadonlyArray<readonly [JobModality, string]> = [
  ['presencial', 'presencial|on[ -]?site|in[ -]?office'],
  ['hibrido', 'hibrid[oa]|hybrid'],
  ['remoto', 'remot[oa]|remote|home[ -]?office'],
];
const modalityTerm = `(?:${MODALITIES.map(([, terms]) => terms).join('|')})`;
const hasModality = new RegExp(`\\b${modalityTerm}\\b`);
const negatedModality = new RegExp([
  `\\b(?:not|no|nao|sem)(?:\\s+(?:a|an|e|is|um|uma|fully|completamente|totalmente))*\\s+${modalityTerm}\\b`,
  `\\b${modalityTerm}(?:\\s+(?:work|working|option))?\\s+(?:(?:e|is|are)\\s+)?(?:not|nao)\\s+(?:available|allowed|supported|permitid[oa]|disponivel)\\b`,
].join('|'));
const namedModalities = MODALITIES.map(([kind, terms]) => [kind, new RegExp(`\\b(?:${terms})\\b`)] as const);

function singleModality(text: string) {
  if (negatedModality.test(text)) return null;
  const named = namedModalities.filter(([, pattern]) => pattern.test(text));
  return named.length === 1 ? named[0][0] : null;
}

// Keep unnamed and regional locations neutral. Recognize explicit country names in PT/EN.
const COUNTRIES = [
  /\b(?:brasil|brazil)\b/, /\b(?:alemanha|germany|deutschland)\b/, /\bportugal\b/,
  /\b(?:estados unidos(?: da america)?|united states(?: of america)?|usa)\b/,
  /\b(?:reino unido|united kingdom|uk)\b/, /\bcanada\b/, /\b(?:espanha|spain)\b/,
  /\b(?:franca|france)\b/, /\b(?:italia|italy)\b/, /\b(?:paises baixos|netherlands)\b/,
];

function namedCountries(location: string) {
  return COUNTRIES.filter((country) => country.test(location));
}

export function createDeclaredJobPriority(role: string | readonly string[], locationOrModality: string, work?: WorkPreference) {
  const desired = (typeof role === 'string' ? [role] : role).map(roleWords).filter((words) => words.length > 0);
  const preferredLocation = normalized(work?.location ?? locationOrModality);
  const legacyModality = singleModality(preferredLocation);
  const wantedModalities = work?.modalities ?? (legacyModality ? [legacyModality] : []);
  const preferredCountries = namedCountries(preferredLocation);
  const preferredCity = work ? preferredLocation.split(',')[0].trim() : '';
  // Match both common spellings of the city in Portuguese and English/German.
  const normalizeCity = (text: string) => text.replace(/\bberlim\b/g, 'berlin')
    .split(/[^\p{L}\p{N}]+/u).filter(Boolean).join(' ');

  return (job: Pick<JobApplication, 'role' | 'location' | 'jobDescription'>) => {
    const words = desired.length > 0 ? new Set(roleWords(job.role)) : null;
    const roleBoost = words && desired.some((position) => position.every((word) => words.has(word))) ? 12 : 0;
    const jobLocation = normalized(job.location ?? '');
    const jobCountries = namedCountries(jobLocation);
    const differentCountry = preferredCountries.length && jobCountries.length &&
      !preferredCountries.some((country) => jobCountries.includes(country));
    const cityBoost = preferredCity && !differentCountry &&
      ` ${normalizeCity(jobLocation)} `.includes(` ${normalizeCity(preferredCity)} `) ? 5 : 0;
    if (wantedModalities.length === 0 || differentCountry) return roleBoost + cityBoost;

    const publishedTexts = [jobLocation, normalized(job.role), normalized(job.jobDescription)];
    if (publishedTexts.some((text) => negatedModality.test(text))) return roleBoost + cityBoost;
    const publishedText = publishedTexts.find((text) => hasModality.test(text));
    const publishedModality = publishedText ? singleModality(publishedText) : null;
    return roleBoost + cityBoost + (publishedModality && wantedModalities.includes(publishedModality) ? 5 : 0);
  };
}
