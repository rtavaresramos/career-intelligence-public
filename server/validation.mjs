import { isPreparationStatus } from '../src/domain/application-preparation.ts';

export const JOB_STATUSES = [
  'Para avaliar',
  'Em preparo',
  'Aguardando confirmação',
  'Aplicado',
  'Follow-up',
  'Entrevista',
  'Oferta',
  'Encerrada',
  'Rejeitada',
];

export const MAX_BODY_BYTES = 512 * 1024;

export const LIMITS = {
  companyMax: 160,
  roleMax: 160,
  jobDescriptionMax: 50_000,
  locationMax: 120,
  sourceUrlMax: 500,
  noteMax: 500,
  queryMax: 300,
};

export function isJobStatus(value) {
  return typeof value === 'string' && JOB_STATUSES.includes(value);
}

export function normalizeSearch(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();
}

function isSafeHttpUrl(raw) {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function validateCreatePayload(payload, editing = false) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return { ok: false, error: 'Corpo da requisição inválido.', code: 'INVALID_BODY' };
  }

  const company = typeof payload.company === 'string' ? payload.company.trim() : '';
  const role = typeof payload.role === 'string' ? payload.role.trim() : '';
  const jobDescription =
    typeof payload.jobDescription === 'string' ? payload.jobDescription.trim() : '';
  const assistedCapture = payload.assistedCapture === true;
  const status = assistedCapture || payload.status === undefined ? 'Para avaliar' : payload.status;
  const location = typeof payload.location === 'string' ? payload.location.trim() : '';
  const sourceUrl = typeof payload.sourceUrl === 'string' ? payload.sourceUrl.trim() : '';
  const rawRating = payload.excitementRating;
  const excitementRating =
    rawRating === undefined || rawRating === null
      ? null
      : Number(rawRating);
  const rawPlaybook = payload.hrScreenPlaybook;
  const hrScreenPlaybook =
    rawPlaybook === undefined || rawPlaybook === null
      ? null
      : rawPlaybook;
  const rawPreparedDraft = payload.preparedDraft;
  const preparedDraft =
    rawPreparedDraft === undefined || rawPreparedDraft === null
      ? null
      : rawPreparedDraft;
  const rawJobSummary = payload.jobSummary;
  const jobSummary =
    typeof rawJobSummary === 'string' && rawJobSummary.trim()
      ? rawJobSummary.trim().slice(0, 12_000)
      : null;
  const rawHiringContact = payload.hiringContact;
  const hiringContact =
    rawHiringContact && typeof rawHiringContact === 'object' && !Array.isArray(rawHiringContact)
      ? rawHiringContact
      : null;

  if (!company || company.length > LIMITS.companyMax) {
    return { ok: false, error: 'Empresa obrigatória (até 160 caracteres).', code: 'INVALID_COMPANY' };
  }
  if (!role || role.length > LIMITS.roleMax) {
    return { ok: false, error: 'Cargo obrigatório (até 160 caracteres).', code: 'INVALID_ROLE' };
  }
  if (!jobDescription || jobDescription.length > LIMITS.jobDescriptionMax) {
    return {
      ok: false,
      error: 'Job Description obrigatória (até 50.000 caracteres).',
      code: 'INVALID_JD',
    };
  }
  if (!isJobStatus(status)) {
    return { ok: false, error: 'Estado da vaga inválido.', code: 'INVALID_STATUS' };
  }
  if (!editing && isPreparationStatus(status)) {
    return { ok: false, error: 'Use o fluxo de preparo para registrar esta etapa.', code: 'PREPARATION_REQUIRED' };
  }
  if (location.length > LIMITS.locationMax) {
    return { ok: false, error: 'Localização excede 120 caracteres.', code: 'INVALID_LOCATION' };
  }
  if (assistedCapture && !sourceUrl) {
    return { ok: false, error: 'Informe o link da vaga.', code: 'INVALID_URL' };
  }
  if (sourceUrl) {
    if (sourceUrl.length > LIMITS.sourceUrlMax || !isSafeHttpUrl(sourceUrl)) {
      return { ok: false, error: 'URL da vaga inválida.', code: 'INVALID_URL' };
    }
  }

  if (excitementRating !== null && ![1, 2, 3].includes(excitementRating)) {
    return { ok: false, error: 'Avaliação de entusiasmo deve ser 1, 2 ou 3 estrelas.', code: 'INVALID_RATING' };
  }
  if (hrScreenPlaybook !== null && (typeof hrScreenPlaybook !== 'object' || Array.isArray(hrScreenPlaybook))) {
    return { ok: false, error: 'Playbook de entrevista inválido.', code: 'INVALID_PLAYBOOK' };
  }
  if (preparedDraft !== null && (typeof preparedDraft !== 'object' || Array.isArray(preparedDraft))) {
    return { ok: false, error: 'Rascunho de documentos inválido.', code: 'INVALID_PREPARED_DRAFT' };
  }

  return {
    ok: true,
    value: {
      company,
      role,
      jobDescription,
      status,
      location: location || null,
      sourceUrl: sourceUrl || null,
      excitementRating,
      hrScreenPlaybook,
      preparedDraft,
      jobSummary,
      hiringContact,
      assistedCapture,
    },
  };
}

export function validateUpdatePayload(payload, existing) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return { ok: false, error: 'Corpo da requisição inválido.', code: 'INVALID_BODY' };
  }

  const merged = {
    company: payload.company !== undefined ? payload.company : existing.company,
    role: payload.role !== undefined ? payload.role : existing.role,
    jobDescription:
      payload.jobDescription !== undefined ? payload.jobDescription : existing.jobDescription,
    status: existing.status,
    location: payload.location !== undefined ? payload.location : existing.location ?? '',
    sourceUrl: payload.sourceUrl !== undefined ? payload.sourceUrl : existing.sourceUrl ?? '',
    excitementRating:
      payload.excitementRating !== undefined ? payload.excitementRating : existing.excitementRating ?? null,
    hrScreenPlaybook:
      payload.hrScreenPlaybook !== undefined ? payload.hrScreenPlaybook : existing.hrScreenPlaybook ?? null,
    preparedDraft:
      payload.preparedDraft !== undefined ? payload.preparedDraft : existing.preparedDraft ?? null,
    jobSummary:
      payload.jobSummary !== undefined ? payload.jobSummary : existing.jobSummary ?? null,
    hiringContact:
      payload.hiringContact !== undefined ? payload.hiringContact : existing.hiringContact ?? null,
  };

  return validateCreatePayload(merged, true);
}

export function validateStatusPayload(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return { ok: false, error: 'Corpo da requisição inválido.', code: 'INVALID_BODY' };
  }
  if (!isJobStatus(payload.toStatus)) {
    return { ok: false, error: 'Estado de destino inválido.', code: 'INVALID_STATUS' };
  }
  const note = typeof payload.note === 'string' ? payload.note.trim() : '';
  if (note.length > LIMITS.noteMax) {
    return { ok: false, error: 'Nota excede 500 caracteres.', code: 'INVALID_NOTE' };
  }
  return { ok: true, value: { toStatus: payload.toStatus, note: note || null } };
}
