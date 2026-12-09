import type { JobApplication, JobStatus } from './types.ts';

export type PreparationAction = 'download' | 'confirm';

export function isPreparationAction(value: unknown): value is PreparationAction {
  return value === 'download' || value === 'confirm';
}

export function isPreparationStatus(status: string): boolean {
  return status === 'Aguardando confirmação' || status === 'Aplicado';
}

interface PreparationTransition {
  status: JobStatus;
  note: string;
  downloadedAt: string | null;
  appliedAt: string | null;
}

export function preparationTransition(job: JobApplication, action: PreparationAction, now: string):
  | { transition: PreparationTransition | null }
  | { error: string } {
  if (action === 'download') {
    if (job.downloadedAt || job.appliedAt) return { transition: null };
    if (job.status !== 'Em preparo') return { error: 'Mova a vaga para Em preparo antes de baixar.' };
    return { transition: {
      status: 'Aguardando confirmação',
      note: 'Documento da candidatura baixado.',
      downloadedAt: now,
      appliedAt: null,
    } };
  }

  if (job.appliedAt) return { transition: null };
  if (job.status !== 'Aguardando confirmação' || !job.downloadedAt) {
    return { error: 'Baixe um documento antes de confirmar a candidatura.' };
  }
  return { transition: {
    status: 'Aplicado',
    note: 'Envio da candidatura confirmado manualmente.',
    downloadedAt: job.downloadedAt,
    appliedAt: now,
  } };
}
