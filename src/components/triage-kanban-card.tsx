import { Button, KanbanCard, type KanbanCardItem, type KanbanColumnItem } from '@personal-platform/ui';
import { Check, FileText, X } from 'lucide-react';
import * as React from 'react';
import { isPreparationStatus } from '../domain/application-preparation.ts';
import { compareJobPreferences } from '../domain/job-preference-match.ts';
import { readCachedSemanticPosition } from './job-preference-match.tsx';
import type { Profile } from '../domain/profile.ts';
import { isJobStatus, type JobApplication, type JobStatus } from '../domain/types.ts';

function ScoreRing({
  value,
  label,
  suffix = '',
}: {
  value: number;
  label: string;
  suffix?: string;
}) {
  const clamped = Math.max(0, Math.min(100, Math.round(value)));
  const size = 38;
  const stroke = 3.5;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;
  const strokeColor =
    clamped >= 75
      ? '#10b981'
      : clamped >= 50
        ? '#f59e0b'
        : '#f43f5e';

  return (
    <div
      className="inline-flex items-center gap-1.5"
      title={`${label}: ${clamped}${suffix || '/100'}`}
    >
      <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden="true">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeWidth={stroke}
            className="text-muted-foreground/25"
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={strokeColor}
            strokeWidth={stroke}
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            strokeLinecap="round"
          />
        </svg>
        <span
          className="absolute text-[10px] font-semibold tabular-nums"
          style={{ color: strokeColor }}
        >
          {clamped}{suffix}
        </span>
      </div>
      <span className="text-[11px] font-medium text-muted-foreground">{label}</span>
    </div>
  );
}

export interface TriageKanbanCardProps {
  card: KanbanCardItem;
  column: KanbanColumnItem;
  movableColumns: KanbanColumnItem[];
  job?: JobApplication;
  profile?: Partial<Profile>;
  onOpenDetail: (id: string) => void;
  onMoveStatus: (id: string, status: JobStatus) => Promise<void>;
  onAccept: (job: JobApplication) => Promise<void>;
  onRequestReject: (job: JobApplication, trigger?: HTMLElement | null) => void;
  onAnalyze?: (job: JobApplication) => void;
}

const SUBMITTED_STATUSES = new Set<JobStatus>([
  'Aplicado',
  'Follow-up',
  'Entrevista',
  'Oferta',
  'Encerrada',
]);

export function TriageKanbanCard({
  card,
  column,
  movableColumns,
  job,
  profile,
  onOpenDetail,
  onMoveStatus,
  onAccept,
  onRequestReject,
  onAnalyze,
}: TriageKanbanCardProps) {
  const showTriageActions = job?.status === 'Para avaliar';
  const resumeScore = job?.preparedDraft?.resumeReport?.score?.overall ?? null;
  const docsScore = job?.preparedDraft?.report?.score?.overall ?? null;
  const hasDocScores = resumeScore !== null || docsScore !== null;
  const preferenceFit = React.useMemo(
    () => (job && profile
      ? compareJobPreferences(job, profile as Profile, { semanticPosition: readCachedSemanticPosition(job.id) })
      : null),
    [job, profile],
  );
  const showScores = Boolean(job && (hasDocScores || (SUBMITTED_STATUSES.has(job.status) && preferenceFit?.percentage !== null)));
  const showAnalyzeAction = Boolean(job && !hasDocScores && job.status !== 'Rejeitada' && onAnalyze);
  const hasFooter = Boolean((job && showTriageActions) || showAnalyzeAction || showScores);

  return (
    <div
      className={
        hasFooter
          ? 'overflow-hidden rounded-xl border border-hairline bg-surface-elevated shadow-sm'
          : 'rounded-xl bg-surface-elevated'
      }
    >
      <div className={hasFooter ? '[&>*]:rounded-none [&>*]:border-0 [&>*]:bg-transparent [&>*]:shadow-none' : ''}>
        <KanbanCard
          card={card}
          column={column}
          allColumns={movableColumns}
          onMove={(cardId, _src, targetColId) => {
            if (isJobStatus(targetColId) && !isPreparationStatus(targetColId)) {
              void onMoveStatus(cardId, targetColId);
            }
          }}
          onClick={() => onOpenDetail(card.id)}
        />
      </div>

      {job && showTriageActions && (
        <div className="flex items-center gap-2 border-t border-hairline bg-surface/60 px-3 py-2">
          <Button
            type="button"
            size="sm"
            variant="glass-accent"
            className="flex-1"
            aria-label={`Accept ${job.role} at ${job.company}`}
            onClick={() => void onAccept(job)}
          >
            <Check className="size-3.5" />
            Accept
          </Button>
          <Button
            type="button"
            size="sm"
            variant="glass"
            className="flex-1"
            aria-label={`Reject ${job.role} at ${job.company}`}
            onClick={(event) => onRequestReject(job, event.currentTarget)}
          >
            <X className="size-3.5" />
            Reject
          </Button>
        </div>
      )}

      {job && showAnalyzeAction && (
        <div className="flex border-t border-hairline bg-surface/60 px-3 py-2">
          <Button
            type="button"
            size="sm"
            variant="glass"
            className="min-w-0 flex-1"
            aria-label={`Analyze resume for ${job.role} at ${job.company}`}
            onClick={() => onAnalyze?.(job)}
          >
            <FileText className="size-3.5 shrink-0" aria-hidden="true" />
            Analyze resume
          </Button>
        </div>
      )}

      {showScores && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-hairline bg-surface/60 px-3 py-2">
          {resumeScore !== null && (
            <ScoreRing value={resumeScore} label="CV" />
          )}
          {docsScore !== null && (resumeScore === null || Math.round(docsScore) !== Math.round(resumeScore)) && (
            <ScoreRing value={docsScore} label="Docs" />
          )}
          {preferenceFit?.percentage !== null && preferenceFit?.percentage !== undefined && (
            <ScoreRing value={preferenceFit.percentage} label="Fit" suffix="%" />
          )}
        </div>
      )}
    </div>
  );
}
