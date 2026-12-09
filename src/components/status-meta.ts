import type { BadgeProps, KanbanColumnItem } from '@personal-platform/ui';
import type { JobStatus } from '../domain/types.ts';

export interface StatusMeta {
  label: string;
  statusDot: NonNullable<KanbanColumnItem['statusDot']>;
  badgeVariant: NonNullable<BadgeProps['variant']>;
  shortHint: string;
}

export const STATUS_META: Record<JobStatus, StatusMeta> = {
  'Para avaliar': {
    label: 'To review',
    statusDot: 'away',
    badgeVariant: 'secondary',
    shortHint: 'Initial screening and review of the job description',
  },
  'Em preparo': {
    label: 'In preparation',
    statusDot: 'cyan',
    badgeVariant: 'accent',
    shortHint: 'Tailor examples and application materials',
  },
  'Aguardando confirmação': {
    label: 'Awaiting confirmation',
    statusDot: 'scheduled',
    badgeVariant: 'outline',
    shortHint: 'Documents downloaded and awaiting manual confirmation',
  },
  Aplicado: {
    label: 'Application submitted',
    statusDot: 'accent',
    badgeVariant: 'default',
    shortHint: 'Submission confirmed by the user',
  },
  'Follow-up': {
    label: 'Follow-up',
    statusDot: 'scheduled',
    badgeVariant: 'accent',
    shortHint: 'Recruiter outreach and post-application follow-up',
  },
  Entrevista: {
    label: 'Interview',
    statusDot: 'online',
    badgeVariant: 'accent',
    shortHint: 'Active interview stages',
  },
  Oferta: {
    label: 'Offer',
    statusDot: 'online',
    badgeVariant: 'default',
    shortHint: 'Offer received and under review',
  },
  Encerrada: {
    label: 'Closed',
    statusDot: 'offline',
    badgeVariant: 'secondary',
    shortHint: 'Application process completed or withdrawn',
  },
  Rejeitada: {
    label: 'Rejected',
    statusDot: 'busy',
    badgeVariant: 'destructive',
    shortHint: 'Application archived after rejection',
  },
};

export function statusLabel(status: JobStatus): string {
  return STATUS_META[status].label;
}
