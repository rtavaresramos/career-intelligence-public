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
import { ArrowRight, Check, ChevronDown, ChevronRight, ExternalLink, MoreHorizontal, Pencil, Plus, X } from 'lucide-react';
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
  const [collapsed, setCollapsed] = React.useState<Record<string, boolean>>({});

  const groupedByStatus = React.useMemo(
    () =>
      JOB_STATUSES.map((status) => ({
        status,
        label: statusLabel(status),
        dot: STATUS_META[status].statusDot,
        jobs: applications.filter((job) => job.status === status),
      })).filter((group) => group.jobs.length > 0),
    [applications],
  );

  const toggleGroup = (status: JobStatus) => {
    setCollapsed((prev) => ({ ...prev, [status]: !prev[status] }));
  };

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
    <div className="@container flex min-w-0 flex-col gap-5">
      {groupedByStatus.map((group) => {
        const isCollapsed = Boolean(collapsed[group.status]);
        return (
          <section key={group.status} className="flex min-w-0 flex-col gap-2">
            <button
              type="button"
              onClick={() => toggleGroup(group.status)}
              aria-expanded={!isCollapsed}
              className="flex w-full items-center justify-between gap-2 rounded-lg border border-hairline/80 bg-surface-elevated/50 px-3 py-2 text-left transition-colors hover:bg-surface-elevated"
            >
              <div className="flex items-center gap-2">
                {isCollapsed ? (
                  <ChevronRight className="size-3.5 text-muted-foreground" aria-hidden="true" />
                ) : (
                  <ChevronDown className="size-3.5 text-muted-foreground" aria-hidden="true" />
                )}
                <span
                  className="size-2 rounded-full"
                  style={{ backgroundColor: group.dot }}
                  aria-hidden="true"
                />
                <span className="text-xs font-semibold uppercase tracking-wide text-foreground">
                  {group.label}
                </span>
                <Badge variant="outline" className="h-5 px-1.5 font-mono text-[11px]">
                  {group.jobs.length}
                </Badge>
              </div>
              <span className="text-[11px] text-muted-foreground">
                {isCollapsed ? 'Expand' : 'Collapse'}
              </span>
            </button>

            {!isCollapsed && (
              <>
                <Table density="compact" containerClassName="hidden @min-[700px]:block" className="table-fixed">
                  <TableCaption className="sr-only">{group.label} applications</TableCaption>
                  <TableHeader>
                    <TableRow>
                      <TableHead scope="col">Role</TableHead>
                      <TableHead scope="col" className="w-[18%]">Company</TableHead>
                      <TableHead scope="col" className="w-44">Stage</TableHead>
                      <TableHead scope="col" className="w-28 text-right">Updated</TableHead>
                      <TableHead scope="col" numeric className="w-20">Events</TableHead>
                      <TableHead scope="col" className="w-16 text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {group.jobs.map((job) => (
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

                <ul aria-label={`${group.label} applications`} className="grid min-w-0 gap-2.5 @min-[700px]:hidden">
                  {group.jobs.map((job) => (
                    <li key={job.id} className="min-w-0">
                      <TableMobileCard
                        title={title(job)}
                        value={actions(job)}
                        subtitle={
                          <div className="grid gap-1 whitespace-normal">
                            <span>{[job.company, job.location].filter(Boolean).join(' · ')}</span>
                            <span><time dateTime={job.updatedAt}>{formatShortDate(job.updatedAt)}</time>
                              {' · '}{job.statusEvents.length} {job.statusEvents.length === 1 ? 'event' : 'events'}
                            </span>
                            {belowFloor(job)}
                          </div>
                        }
                        metadata={stage(job)}
                      />
                    </li>
                  ))}
                </ul>
              </>
            )}
          </section>
        );
      })}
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
