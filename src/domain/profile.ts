import type { DocumentSource } from './grader/schema.ts';
import type { ProfileField } from './profile-changes.ts';
import { PROFILE_FIELDS } from './profile-changes.ts';
import type { SalaryPreference, WorkPreference } from './profile-preferences.ts';

export type Profile = Record<ProfileField, string> & {
  targetRoles?: string[];
  workPreference?: WorkPreference;
  salaryPreference?: SalaryPreference;
  noticePeriod?: string;
};

export type ProfileSummary = Pick<Profile, 'targetRole' | 'targetRoles' | 'salaryRange' | 'locationFilter' | 'workPreference' | 'salaryPreference'>;

export function desiredPositions(profile?: Pick<Profile, 'targetRole' | 'targetRoles'>): string[] {
  return (profile?.targetRoles ?? [profile?.targetRole ?? '']).map((value) => value.trim()).filter(Boolean);
}

export function withDesiredPositions(profile: Profile, targetRoles: string[]): Profile {
  return { ...profile, targetRoles, targetRole: targetRoles.find((value) => value.trim()) ?? '' };
}

const ROLE_HINTS = [
  ['Engenharia de Frontend', /front[ -]?end/i, /react|\bcss\b|vue|angular/i],
  ['Engenharia de Backend', /back[ -]?end/i, /sql|servidor|\bapis?\b/i],
  ['Engenharia Full Stack', /full[ -]?stack/i, undefined],
  ['Design de Produto', /design (?:de produto|lead)|product design|\bux\b/i, /figma|\bui\b/i],
  ['Product Management', /product manag|product owner|gest[aã]o de produto|gerente de produto/i, /roadmap|backlog/i],
  ['Data Analysis', /analista de dados|data analy|datenanalys/i, /analytics|python/i],
  ['Marketing', /marketing/i, /m[ií]dia paga|paid media/i],
] as const;

export function suggestTargetRoles(profile: Profile, cv?: string): string[] {
  const background = cv ?? `${profile.experience} ${profile.skills}`;
  const matchingTitles = ROLE_HINTS.filter(([, title]) => title.test(background));
  const matchingSkills = ROLE_HINTS.filter(([, , skill]) => skill?.test(background));
  const roles = [...matchingTitles, ...matchingSkills, ...(cv === undefined ? ROLE_HINTS : [])];
  return [...new Set(roles.map(([label]) => label))];
}

const CV_HEADINGS: Record<string, ProfileField> = {
  experiencia: 'experience', experiencias: 'experience',
  'experiencia profissional': 'experience', 'experiencias profissionais': 'experience',
  experience: 'experience', 'work experience': 'experience', 'professional experience': 'experience',
  berufserfahrung: 'experience',
  formacao: 'education', 'formacao academica': 'education', education: 'education',
  ausbildung: 'education', studium: 'education',
  cursos: 'courses', certificacoes: 'courses', 'courses and certifications': 'courses',
  idiomas: 'languages', languages: 'languages', sprachen: 'languages',
  habilidades: 'skills', competencias: 'skills', skills: 'skills',
  ferramentas: 'skills', 'technical skills': 'skills', kenntnisse: 'skills', fahigkeiten: 'skills',
};

export function prefillProfile(cv: string, profile: Profile): Profile {
  const extracted: Partial<Profile> = {};
  let field: ProfileField | undefined;
  for (const line of cv.split(/\r?\n/)) {
    const heading = line.trim().toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/:$/, '');
    if (Object.hasOwn(CV_HEADINGS, heading)) {
      field = CV_HEADINGS[heading];
    } else if (/^(contato|contact|resumo|summary|objetivo|objective|projetos|projects)$/.test(heading)) {
      field = undefined;
    } else if (field && line.trim()) {
      const content = extracted[field] ?? '';
      if (content.length < 6_000) extracted[field] = [content, line].filter(Boolean).join('\n').slice(0, 6_000);
    }
  }
  const next = { ...profile };
  for (const field of PROFILE_FIELDS) {
    if (!next[field].trim() && extracted[field]) next[field] = extracted[field];
  }
  return next;
}


export type DocumentKind = 'cv' | 'letter';
export interface OriginalPdfUpload {
  name: string;
  base64: string;
}

export interface DocumentVersion {
  id: string;
  kind: DocumentKind;
  title: string;
  text: string;
  version: number;
  createdAt: string;
  updatedAt?: string;
  origin?: 'onboarding' | 'profile';
  sourceKind?: DocumentSource;
  originalPdfName?: string;
}
export interface Evidence {
  id: string;
  text: string;
  single?: true;
}

export type ProfileImageKind = 'avatar' | 'cover';

export interface HistoricalCompanyRecord {
  company: string;
  count: number;
  roles: string[];
}

export interface ProfileState {
  profile: Profile;
  evidence: Evidence[];
  documents: DocumentVersion[];
  activeDocuments: Record<DocumentKind, string | null>;
  cleanupPending: boolean;
  images?: Partial<Record<ProfileImageKind, string>>;
  historicalCompanies?: HistoricalCompanyRecord[];
}

export type ProfileAction =
  | { type: 'save'; profile: Profile; evidence?: string; baseCv?: string; sourceKind?: DocumentSource; originalPdf?: OriginalPdfUpload }
  | { type: 'addEvidence'; text: string }
  | { type: 'updateEvidence'; id: string; text: string }
  | { type: 'removeEvidence'; id: string }
  | { type: 'updateSummary'; summary: ProfileSummary }
  | { type: 'document'; kind: DocumentKind; title: string; text: string; sourceKind?: DocumentSource; originalPdf?: OriginalPdfUpload }
  | { type: 'updateDocument'; id: string; title: string; text: string; sourceKind?: DocumentSource; originalPdf?: OriginalPdfUpload }
  | { type: 'removeDocument'; id: string }
  | { type: 'activate'; id: string }
  | { type: 'profileImage'; kind: ProfileImageKind; dataUrl: string | null; ifEmpty?: boolean }
  | { type: 'erase' };

export interface ProfileRepository {
  originalPdfUrl?(id: string): string;
  read(): Promise<ProfileState>;
  change(action: ProfileAction): Promise<ProfileState>;
}

export { PROFILE_FIELDS, HISTORY_FIELDS, EVIDENCE_TEXT_LIMIT, splitEvidence, normalizeProfileEvidence, emptyProfileState, applyProfileChange } from './profile-changes.ts';
export type { ProfileField } from './profile-changes.ts';
