import type { DocumentSource } from './grader/schema.ts';
import { PDF_LIMITS } from './pdf/contract.ts';
import { profileSalaryError, SALARY_CURRENCIES, SALARY_PERIODS, WORK_MODALITIES, type SalaryPreference, type WorkPreference } from './profile-preferences.ts';
import type {
  DocumentKind,
  DocumentVersion,
  Evidence,
  Profile,
  ProfileAction,
  ProfileState,
  ProfileSummary,
} from './profile.ts';

export const PROFILE_FIELDS = [
  'experience', 'education', 'courses', 'languages', 'skills', 'targetRole',
  'salaryRange', 'locationFilter',
] as const;
export type ProfileField = typeof PROFILE_FIELDS[number];

export const HISTORY_FIELDS: ReadonlyArray<readonly [ProfileField, string]> = [
  ['experience', 'Professional experience'],
  ['education', 'Education'],
  ['courses', 'Cursos'],
  ['languages', 'Idiomas'],
  ['skills', 'Habilidades'],
];

export const EVIDENCE_TEXT_LIMIT = 6_000;
const EVIDENCE_LIMIT = 100;
const EVIDENCE_MARKER = /^\s*(?:\d{1,3}[.)]|[-*+•●▪–—])\s+/u;

export function splitEvidence(text: string): string[] {
  const trimmed = text.trim();
  if (!trimmed) return [];
  const entries: string[] = [];
  let lines: string[] = [];
  let hasMarker = false;

  for (const line of trimmed.split(/\r?\n/u)) {
    const marker = line.match(EVIDENCE_MARKER);
    if (marker && line.slice(marker[0].length).trim()) {
      if (hasMarker) {
        entries.push(lines.join('\n').trim());
        lines = [];
      }
      hasMarker = true;
      lines.push(line.slice(marker[0].length));
    } else {
      lines.push(line);
    }
  }
  if (!entries.length) {
    if (!trimmed.includes('\n') && /^1[.)]\s/u.test(trimmed)) {
      const markers = Array.from(trimmed.matchAll(/(?:^|\s)(\d{1,3})[.)]\s+/gu));
      if (markers.length > 1 && markers.every((marker, index) => Number(marker[1]) === index + 1)) {
        const inline = markers.map((marker, index) =>
          trimmed.slice(marker.index + marker[0].length, markers[index + 1]?.index).trim());
        if (inline.every(Boolean)) return inline;
      }
    }
    return [trimmed];
  }
  entries.push(lines.join('\n').trim());
  return entries;
}

export function normalizeProfileEvidence(state: ProfileState): ProfileState {
  let changed = false;
  const evidence = state.evidence.flatMap((item): Evidence[] => {
    if (item.single) return [item];
    const entries = splitEvidence(item.text);
    if (entries.length < 2) return [item];
    changed = true;
    return entries.map((text, index) => ({
      id: index === 0 ? item.id : `${item.id}:${index}`,
      text,
      single: true,
    }));
  });
  return changed ? { ...state, evidence } : state;
}

export function emptyProfileState(): ProfileState {
  return {
    profile: {
      experience: '', education: '', courses: '', languages: '', skills: '',
      targetRole: '', salaryRange: '', locationFilter: '',
    },
    evidence: [],
    documents: [],
    activeDocuments: { cv: null, letter: null },
    cleanupPending: false,
  };
}

function profileError(message: string, status = 400) {
  return Object.assign(new Error(message), { status, code: 'PROFILE_CHANGE_FAILED' });
}

function checkedText(value: unknown, limit: number, required = false): string {
  if (typeof value !== 'string' || value.length > limit || (required && !value.trim())) {
    throw profileError(`Fill the field with up to ${limit} characters.`);
  }
  return value.trim();
}

function addDocument(
  state: ProfileState, kind: DocumentKind, title: string, text: string,
  origin?: DocumentVersion['origin'], sourceKind?: DocumentSource,
): ProfileState {
  if (state.documents.length >= 100) throw profileError('The library already has 100 versions.');
  const document: DocumentVersion = {
    id: crypto.randomUUID(),
    kind, title, text, origin,
    ...(sourceKind === 'pdf' ? { sourceKind } : {}),
    version: Math.max(0, ...state.documents.filter((item) => item.kind === kind).map((item) => item.version)) + 1,
    createdAt: new Date().toISOString(),
  };
  return {
    ...state,
    documents: [document, ...state.documents],
    activeDocuments: {
      ...state.activeDocuments,
      [kind]: state.activeDocuments[kind] ?? (!origin || state.evidence.length > 0 ? document.id : null),
    },
  };
}

function saveProfileDetails(
  state: ProfileState, profile: Profile, evidenceInput = '', cvInput = '', sourceKind?: DocumentSource,
): ProfileState {
  const description = checkedText(evidenceInput, EVIDENCE_TEXT_LIMIT);
  const baseCv = checkedText(cvInput, sourceKind === 'pdf' ? PDF_LIMITS.characters : 50_000);
  const entries = splitEvidence(description);
  if (entries.length && state.evidence.length + entries.length > EVIDENCE_LIMIT) {
    throw profileError('The profile holds up to 100 achievements. Remove one before adding others.');
  }
  const added = entries.map((text): Evidence => ({ id: crypto.randomUUID(), text, single: true }));
  const evidence = [...state.evidence, ...added];
  let next = { ...state, profile, evidence };
  if (baseCv) {
    return addDocument(next, 'cv', 'Base resume', baseCv, 'onboarding', sourceKind);
  }

  const prior = state.documents.find((item) => item.kind === 'cv' && item.origin);
  if (!prior || prior.origin === 'profile') {
    const sections = HISTORY_FIELDS.flatMap(([field, label]) => profile[field] ? [`${label}\n${profile[field]}`] : []);
    const latestEvidence = description || evidence.at(-1)?.text;
    if (latestEvidence) sections.push(`Experience evidence\n${latestEvidence}`);
    const text = sections.join('\n\n');
    if (text && text !== prior?.text) next = addDocument(next, 'cv', 'Profile resume', text, 'profile');
  }

  if (evidence.length > 0 && !next.activeDocuments.cv) {
    const draft = next.documents.find((item) => item.kind === 'cv' && item.origin);
    if (draft) next = { ...next, activeDocuments: { ...next.activeDocuments, cv: draft.id } };
  }
  return next;
}

export function applyProfileChange(state: ProfileState, action: ProfileAction): ProfileState {
  if (action?.type === 'erase') return emptyProfileState();
  if (state.cleanupPending) throw profileError('Finish deletion before saving new data.', 409);
  if (action?.type === 'profileImage') {
    const { kind, dataUrl, ifEmpty } = action;
    if (kind !== 'avatar' && kind !== 'cover') throw profileError('Choose a profile photo or cover.');
    if (ifEmpty === true && state.images?.[kind]) return state;
    if (dataUrl !== null && (typeof dataUrl !== 'string' || dataUrl.length > 850_000
      || !/^data:image\/webp;base64,UklGR[A-Za-z0-9+/]+={0,2}$/.test(dataUrl))) {
      throw profileError('Choose a valid profile image.');
    }
    const images = { ...state.images };
    if (dataUrl === null) delete images[kind];
    else images[kind] = dataUrl;
    return { ...state, images };
  }
  state = normalizeProfileEvidence(state);
  if (action?.type === 'save' || action?.type === 'updateSummary') {
    const updatingSummary = action.type === 'updateSummary';
    const input = updatingSummary ? {
      ...state.profile,
      targetRole: action.summary?.targetRole,
      targetRoles: action.summary?.targetRoles,
      salaryRange: action.summary?.salaryRange,
      locationFilter: action.summary?.locationFilter,
      workPreference: action.summary?.workPreference,
      salaryPreference: action.summary?.salaryPreference,
    } : action.profile;
    const profile = emptyProfileState().profile;
    for (const field of PROFILE_FIELDS) {
      profile[field] = checkedText(input?.[field], 6_000);
    }
    if (input?.noticePeriod !== undefined) {
      profile.noticePeriod = checkedText(input.noticePeriod, 600);
    } else if (state.profile.noticePeriod !== undefined) {
      profile.noticePeriod = state.profile.noticePeriod;
    }
    if (input.targetRoles !== undefined) {
      if (!Array.isArray(input.targetRoles) || input.targetRoles.length > 20) {
        throw profileError('The profile holds up to 20 desired positions.');
      }
      const unique = new Map<string, string>();
      for (const raw of input.targetRoles) {
        const position = checkedText(raw, 160);
        const key = position.toLocaleLowerCase('pt-BR');
        if (position && !unique.has(key)) unique.set(key, position);
      }
      profile.targetRoles = [...unique.values()];
      profile.targetRole = profile.targetRoles[0] ?? '';
    }
    const work = input.workPreference;
    if (work !== undefined) {
      const location = checkedText(work?.location, 160);
      if (!Array.isArray(work.modalities) || work.modalities.length > WORK_MODALITIES.length ||
          !work.modalities.every((value) => WORK_MODALITIES.some(([mode]) => mode === value))) {
        throw profileError('Select valid work modalities.');
      }
      profile.workPreference = { location, modalities: [...new Set(work.modalities)] };
    }
    const salary = input.salaryPreference;
    if (salary !== undefined) {
      const minimum = checkedText(salary?.minimum, 15);
      const maximum = checkedText(salary.maximum, 15);
      if ((salary.currency !== '' && !SALARY_CURRENCIES.includes(salary.currency)) ||
          (salary.period !== '' && !SALARY_PERIODS.some(([period]) => period === salary.period))) {
        throw profileError('Select a valid currency and period.');
      }
      profile.salaryPreference = { minimum, maximum, currency: salary.currency, period: salary.period };
      const error = profileSalaryError(profile);
      if (error) throw profileError(error);
    }
    if (action.type === 'updateSummary') return { ...state, profile };
    return saveProfileDetails(state, profile, action.evidence, action.baseCv, action.sourceKind);
  }
  if (action?.type === 'addEvidence') {
    const text = checkedText(action.text, EVIDENCE_TEXT_LIMIT, true);
    return saveProfileDetails(state, state.profile, text);
  }
  if (action?.type === 'updateEvidence' || action?.type === 'removeEvidence') {
    if (!state.evidence.some(item => item.id === action.id)) {
      throw profileError('Achievement not found.', 404);
    }
    if (action.type === 'updateEvidence') {
      const text = checkedText(action.text, EVIDENCE_TEXT_LIMIT, true);
      const evidence = state.evidence.map((item): Evidence =>
        item.id === action.id ? { ...item, text, single: true } : item);
      return { ...state, evidence };
    }

    const evidence = state.evidence.filter(item => item.id !== action.id);
    const activeDocuments = { ...state.activeDocuments };
    if (evidence.length === 0) {
      for (const kind of ['cv', 'letter'] as const) {
        if (state.documents.some(item => item.id === activeDocuments[kind] && item.origin)) {
          activeDocuments[kind] = null;
        }
      }
    }
    return { ...state, evidence, activeDocuments };
  }
  if (action?.type === 'document') {
    if (action.kind !== 'cv' && action.kind !== 'letter') throw profileError('Choose resume or cover letter.');
    const text = checkedText(action.text, action.sourceKind === 'pdf' ? PDF_LIMITS.characters : 50_000, true);
    return addDocument(state, action.kind, checkedText(action.title, 160, true), text, undefined, action.sourceKind);
  }
  if (action?.type === 'updateDocument' || action?.type === 'removeDocument') {
    const document = state.documents.find((item) => item.id === action.id);
    if (!document) throw profileError('Document not found.', 404);
    if (action.type === 'updateDocument') {
      const sourceKind = action.originalPdf || action.sourceKind === 'pdf' ? 'pdf' : document.sourceKind;
      const title = checkedText(action.title, 160, true);
      const text = checkedText(action.text, sourceKind === 'pdf' ? PDF_LIMITS.characters : 50_000, true);
      const updated = { ...document, title, text, ...(sourceKind ? { sourceKind } : {}), updatedAt: new Date().toISOString() };
      return { ...state, documents: state.documents.map((item) => item.id === document.id ? updated : item) };
    }
    const documents = state.documents.filter((item) => item.id !== document.id);
    if (state.activeDocuments[document.kind] !== document.id) return { ...state, documents };
    const next = documents.find((item) => item.kind === document.kind && (!item.origin || state.evidence.length));
    return { ...state, documents, activeDocuments: { ...state.activeDocuments, [document.kind]: next?.id ?? null } };
  }
  if (action?.type === 'activate') {
    const document = state.documents.find((item) => item.id === action.id);
    if (!document) throw profileError('Version not found.', 404);
    if (document.origin && !state.evidence.length) {
      throw profileError('Add an achievement in your profile to use this resume as a base.', 409);
    }
    return { ...state, activeDocuments: { ...state.activeDocuments, [document.kind]: document.id } };
  }
  throw profileError('Invalid profile action.');
}
