import {
  Badge,
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuPortal,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
  EmptyState,
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableCellNumeric,
  TableHead,
  TableHeader,
  TableRow,
  TableMobileCard,
} from '@personal-platform/ui';
import { ArrowRight, Check, ExternalLink, MoreHorizontal, Pencil, Plus, X } from 'lucide-react';
import * as React from 'react';
import { isPreparationStatus } from '../domain/application-preparation.ts';
import type { RankedApplication } from '../domain/preferences.ts';
import {
  formatShortDate,
  JOB_STATUSES,
  type JobApplication,
  type JobStatus,
} from '../domain/types.ts';
import { STATUS_META, statusLabel } from './status-meta.ts';

export interface JobTableProps {
  applications: JobApplication[];
  rankedById?: ReadonlyMap<string, RankedApplication>;
  hasQuery: boolean;
  onOpenDetail: (id: string) => void;
  onEdit: (job: JobApplication) => void;
  onMoveStatus: (id: string, toStatus: JobStatus) => Promise<void>;
  onAcceptJob?: (job: JobApplication) => Promise<void>;
  onRequestRejectJob?: (job: JobApplication, trigger?: HTMLElement | null) => void;
  onClearSearch: () => void;
  onCreateNew: () => void;
}

export function JobTable({
  applications,
  rankedById,
  hasQuery,
  onOpenDetail,
  onEdit,
  onMoveStatus,
  onAcceptJob,
  onRequestRejectJob,
  onClearSearch,
  onCreateNew,
}: JobTableProps) {
  if (applications.length === 0) {
    return (
      <EmptyState
        title={hasQuery ? 'No job found' : 'No saved job'}
        description={
          hasQuery
            ? 'Tente outro termo ou limpe a busca.'
            : 'Enter the company, role, and job description to get started.'
        }
        action={
          hasQuery
            ? { label: 'Limpar busca', onClick: onClearSearch }
             : { label: 'Add job', onClick: onCreateNew, icon: <Plus className="size-4" /> }
        }
      />
    );
  }

  const title = (job: JobApplication) => (
    <Button
      variant="ghost"
      size="sm"
      className="h-auto min-h-6 w-fit max-w-full justify-start whitespace-normal break-words px-0 py-0 text-left font-medium leading-snug text-foreground hover:bg-transparent hover:text-primary-ink"
      onClick={() => onOpenDetail(job.id)}
    >
      {job.role}
    </Button>
  );
  const stage = (job: JobApplication) => (
    <Badge variant={STATUS_META[job.status].badgeVariant}>{statusLabel(job.status)}</Badge>
  );
  const belowFloor = (job: JobApplication) => job.status === 'Para avaliar' && rankedById?.get(job.id)?.hardExcluded
    ? <Badge variant="outline">Abaixo do piso salarial</Badge>
    : null;
  const actions = (job: JobApplication) => (
    <JobRowActions job={job} onOpenDetail={onOpenDetail} onEdit={onEdit}
      onMoveStatus={onMoveStatus} onAcceptJob={onAcceptJob} onRequestRejectJob={onRequestRejectJob} />
  );

  return (
    <div className="@container min-w-0">
      <Table density="compact" containerClassName="hidden @min-[700px]:block" className="table-fixed">
        <TableCaption className="sr-only">Lista de vagas em tabela</TableCaption>
        <TableHeader>
          <TableRow>
            <TableHead scope="col">Cargo</TableHead>
            <TableHead scope="col" className="w-[17%]">Empresa</TableHead>
            <TableHead scope="col" className="w-32">Etapa</TableHead>
            <TableHead scope="col" className="w-28 text-right">Atualizada em</TableHead>
            <TableHead scope="col" numeric className="w-20">Eventos</TableHead>
            <TableHead scope="col" className="w-16 text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {applications.map((job) => (
            <TableRow key={job.id}>
              <TableHead scope="row" className="align-middle font-sans text-foreground">
                <div className="grid min-w-0 gap-0.5">
                  {title(job)}
                  {(job.location || belowFloor(job)) && (
                    <div className="flex flex-wrap items-center gap-1.5 text-muted-foreground">
                      {job.location && <span>{job.location}</span>}
                      {belowFloor(job)}
                    </div>
                  )}
                </div>
              </TableHead>
              <TableCell className="break-words">{job.company}</TableCell>
              <TableCell>{stage(job)}</TableCell>
              <TableCell className="whitespace-nowrap text-right font-mono text-muted-foreground tabular-nums">
                <time dateTime={job.updatedAt}>{formatShortDate(job.updatedAt)}</time>
              </TableCell>
              <TableCellNumeric>{job.statusEvents.length}</TableCellNumeric>
              <TableCell className="text-right">{actions(job)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>

      <ul aria-label="Lista de vagas" className="grid min-w-0 gap-2.5 @min-[700px]:hidden">
        {applications.map((job) => (
          <li key={job.id} className="min-w-0">
            <TableMobileCard
              title={title(job)}
              value={actions(job)}
              subtitle={
                <div className="grid gap-1 whitespace-normal">
                  <span>{[job.company, job.location].filter(Boolean).join(' · ')}</span>
                  <span><time dateTime={job.updatedAt}>{formatShortDate(job.updatedAt)}</time>
                    {' · '}{job.statusEvents.length} {job.statusEvents.length === 1 ? 'evento' : 'eventos'}
                  </span>
                  {belowFloor(job)}
                </div>
              }
              metadata={stage(job)}
            />
          </li>
        ))}
      </ul>
    </div>
  );
}

function JobRowActions({ job, onOpenDetail, onEdit, onMoveStatus, onAcceptJob, onRequestRejectJob }: {
  job: JobApplication;
} & Pick<JobTableProps, 'onOpenDetail' | 'onEdit' | 'onMoveStatus' | 'onAcceptJob' | 'onRequestRejectJob'>) {
  const trigger = React.useRef<HTMLButtonElement>(null);
  const transfersFocus = React.useRef(false);
  const triage = job.status === 'Para avaliar' && Boolean(onAcceptJob || onRequestRejectJob);
  const targetStatuses = JOB_STATUSES.filter((status) => status !== job.status && !isPreparationStatus(status));

  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <Button ref={trigger} type="button" variant="ghost" size="icon"
          className="size-11 @min-[700px]:size-8"
          aria-label={`Actions for ${job.role} at ${job.company}`}>
          <MoreHorizontal aria-hidden="true" className="size-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48"
        onCloseAutoFocus={(event) => {
          if (transfersFocus.current) event.preventDefault();
          transfersFocus.current = false;
        }}>
        <DropdownMenuItem onSelect={() => {
          transfersFocus.current = true;
          onOpenDetail(job.id);
        }}>
          <ExternalLink aria-hidden="true" className="size-4" /> Ver detalhes
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => {
          transfersFocus.current = true;
          onEdit(job);
        }}>
          <Pencil aria-hidden="true" className="size-4" /> Edit job
        </DropdownMenuItem>
        <DropdownMenuSub>
          <DropdownMenuSubTrigger className="gap-2">
            <ArrowRight aria-hidden="true" className="size-4" /> Mover para
          </DropdownMenuSubTrigger>
          <DropdownMenuPortal>
            <DropdownMenuSubContent>
              {targetStatuses.map((status) => (
                <DropdownMenuItem key={status} onSelect={() => void onMoveStatus(job.id, status)}>
                  {statusLabel(status)}
                </DropdownMenuItem>
              ))}
            </DropdownMenuSubContent>
          </DropdownMenuPortal>
        </DropdownMenuSub>
        {triage && <DropdownMenuSeparator />}
        {triage && onAcceptJob && (
          <DropdownMenuItem onSelect={() => void onAcceptJob(job)}>
            <Check aria-hidden="true" className="size-4" /> Aceitar vaga
          </DropdownMenuItem>
        )}
        {triage && onRequestRejectJob && (
          <DropdownMenuItem onSelect={() => {
            transfersFocus.current = true;
            onRequestRejectJob(job, trigger.current);
          }}>
            <X aria-hidden="true" className="size-4" /> Rejeitar vaga
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
