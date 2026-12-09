import {
  ActivityLog,
  Badge,
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
  Button,
  buttonVariants,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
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
  TooltipProvider,
} from '@personal-platform/ui';
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  ExternalLink,
  MapPin,
  MoreHorizontal,
  Pencil,
  RefreshCw,
  Sparkles,
  Star,
  Trash2,
} from 'lucide-react';
import * as React from 'react';
import { findRepeatCompanyApplications } from '../domain/application-quality-checks.ts';
import type { ExcitementRating, HrScreenPlaybook } from '../domain/hr-screen-playbook.ts';
import type { HiringContact } from '../domain/hiring-contact.ts';
import { preparedText } from '../domain/prepared-documents.ts';
import type { Profile, ProfileState } from '../domain/profile.ts';
import { ApplicationQualityCard } from './application-quality-card.tsx';
import { AiCookingStatus, ensureMinDuration } from './ai-cooking-status.tsx';
import { ApplicationAssistantPanel } from './application-assistant-panel.tsx';
import { HrScreenPlaybookCard } from './hr-screen-playbook-card.tsx';
import { InterviewDrillCard } from './interview-drill-card.tsx';
import { PostApplyOutreachCard } from './post-apply-outreach-card.tsx';
import { JobPreferenceMatch } from './job-preference-match.tsx';
import { isPreparationStatus } from '../domain/application-preparation.ts';
import {
  formatDateTime,
  JOB_STATUSES,
  type JobApplication,
  type JobStatus,
} from '../domain/types.ts';
import { InterviewPrepPrototypeSlot } from './interview-prep-prototype-slot.tsx';
import { JobDescriptionTranslation } from './job-description-translation.tsx';
import { ReadAloudButton } from './read-aloud-button.tsx';
import { STATUS_META, statusLabel } from './status-meta.ts';
import { CI_TAP } from '../motion.ts';

export interface JobDetailProps {
  job: JobApplication | null;
  allApplications?: JobApplication[];
  profileState?: ProfileState | null;
  analysis?: React.ReactNode;
  analysisFocusToken?: number;
  profile?: Profile;
  onBack: () => void;
  onEdit: (job: JobApplication) => void;
  onRequestDelete: (job: JobApplication, trigger?: HTMLElement | null) => void;
  onMoveStatus: (id: string, toStatus: JobStatus) => Promise<void>;
  onRateExcitement?: (id: string, rating: ExcitementRating | null) => Promise<void>;
  onSavePlaybook?: (id: string, playbook: HrScreenPlaybook) => Promise<void>;
  onSummarizeJob?: (id: string) => Promise<void>;
  onConfirmSubmitted?: (id: string) => Promise<void>;
  onSaveHiringContact?: (id: string, contact: HiringContact) => Promise<void>;
}

export function useJobDetailNavigation() {
  return (id: string) => {
    window.location.hash = `#/vagas/${encodeURIComponent(id)}`;
  };
}

export function JobDetail({
  job,
  allApplications = [],
  profileState,
  analysis,
  analysisFocusToken,
  profile,
  onBack,
  onEdit,
  onRequestDelete,
  onMoveStatus,
  onRateExcitement,
  onSavePlaybook,
  onSummarizeJob,
  onConfirmSubmitted,
  onSaveHiringContact,
}: JobDetailProps) {
  const actionsTrigger = React.useRef<HTMLButtonElement>(null);
  const analysisPanelRef = React.useRef<HTMLElement>(null);
  const deleteAfterMenuClose = React.useRef(false);
  const [jdView, setJdView] = React.useState<'summary' | 'full'>(job?.jobSummary ? 'summary' : 'full');
  const [summarizing, setSummarizing] = React.useState(false);
  const [confirming, setConfirming] = React.useState(false);
  const [assistantOpen, setAssistantOpen] = React.useState(false);
  const [assistantDraftPrompt, setAssistantDraftPrompt] = React.useState<string | null>(null);
  const [summaryError, setSummaryError] = React.useState<string | null>(null);

  React.useEffect(() => {
    setJdView(job?.jobSummary ? 'summary' : 'full');
    setSummaryError(null);
  }, [job?.id, job?.jobSummary]);

  React.useEffect(() => {
    if (!analysisFocusToken || !analysis) return;
    analysisPanelRef.current?.focus();
    analysisPanelRef.current?.scrollIntoView({ block: 'start' });
  }, [analysisFocusToken]);

  if (!job) {
    return (
      <main id="main-content" tabIndex={-1} aria-label="Job not found" className="outline-none">
        <EmptyState
          title="Job not found"
          description="The requested job may have been deleted or the route identifier does not exist."
          action={{ label: 'Back to applications', onClick: onBack }}
        />
      </main>
    );
  }

  const meta = STATUS_META[job.status];
  const targetStatuses = JOB_STATUSES.filter((status) => status !== job.status && !isPreparationStatus(status));
  const repeatMatches = React.useMemo(
    () => findRepeatCompanyApplications(job, allApplications, profileState?.historicalCompanies),
    [job, allApplications, profileState?.historicalCompanies],
  );
  const activeCvText = React.useMemo(() => {
    if (job.preparedDraft?.documents.cv) {
      return preparedText(job.preparedDraft.documents.cv, false);
    }
    if (!profileState) return '';
    const activeCvId = profileState.activeDocuments.cv;
    return profileState.documents.find((doc) => doc.id === activeCvId)?.text
      ?? profileState.documents.find((doc) => doc.kind === 'cv')?.text
      ?? '';
  }, [job.preparedDraft, profileState]);
  const activeLetterText = React.useMemo(() => {
    if (job.preparedDraft?.documents.letter) {
      return preparedText(job.preparedDraft.documents.letter, false);
    }
    return null;
  }, [job.preparedDraft]);

  return (
    <main id="main-content" tabIndex={-1} aria-labelledby="job-detail-title" className="flex flex-col gap-5 outline-none">
      <Breadcrumb aria-label="Job navigation">
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbLink href="#/" onClick={(event) => {
              if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
              event.preventDefault();
              onBack();
            }}>Candidaturas</BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem><BreadcrumbPage>Detalhes da vaga</BreadcrumbPage></BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>

      <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="grid min-w-0 gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={meta.badgeVariant} className="justify-self-start">{statusLabel(job.status)}</Badge>
            {onRateExcitement && (
              <div className="inline-flex items-center gap-0.5 rounded-md border border-border/60 px-1.5 py-0.5" role="group" aria-label="Excitement rating">
                {([1, 2, 3] as const).map((star) => {
                  const active = (job.excitementRating ?? 0) >= star;
                  return (
                    <button
                      key={star}
                      type="button"
                      aria-label={`Rate ${star} star${star > 1 ? 's' : ''}`}
                      aria-pressed={job.excitementRating === star}
                      className="rounded p-0.5 text-muted-foreground transition hover:text-amber-400"
                      onClick={() =>
                        void onRateExcitement(job.id, job.excitementRating === star ? null : star)
                      }
                    >
                      <Star
                        className={`size-3.5 ${active ? 'fill-amber-400 text-amber-400' : ''}`}
                        aria-hidden="true"
                      />
                    </button>
                  );
                })}
                <span className="ml-1 text-[11px] text-muted-foreground">
                  {job.excitementRating === 3 ? 'Dream' : job.excitementRating === 2 ? 'Solid' : job.excitementRating === 1 ? 'Fallback' : 'Rate'}
                </span>
              </div>
            )}
          </div>
          <h1 id="job-detail-title" className="text-2xl font-semibold leading-tight [overflow-wrap:anywhere] lg:text-3xl">
            {job.role}
          </h1>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted-foreground">
            <span className="inline-flex min-w-0 items-center gap-1.5 text-foreground [overflow-wrap:anywhere]">
              <Building2 aria-hidden="true" className="size-4 shrink-0 text-primary-ink" />
              {job.company}
            </span>
            {job.location && (
              <span className="inline-flex min-w-0 items-center gap-1.5 [overflow-wrap:anywhere]">
                <MapPin aria-hidden="true" className="size-4 shrink-0" />
                {job.location}
              </span>
            )}
            {job.sourceUrl && (
              <a href={job.sourceUrl} target="_blank" rel="noopener noreferrer"
                className={`${buttonVariants({ variant: 'glass', size: 'sm' })} ${CI_TAP}`}>
                <ExternalLink aria-hidden="true" className="size-3.5" />
                Open job posting
              </a>
            )}
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {job.status === 'Aguardando confirmação' && onConfirmSubmitted && (
            <Button
              variant="glass-accent"
              size="sm"
              className={CI_TAP}
              disabled={confirming}
              onClick={async () => {
                setConfirming(true);
                try {
                  await onConfirmSubmitted(job.id);
                } finally {
                  setConfirming(false);
                }
              }}
            >
              <CheckCircle2 aria-hidden="true" className="size-3.5" />
              {confirming ? 'Confirming…' : 'Confirm application submitted'}
            </Button>
          )}
          <Button variant="glass" size="sm" className={CI_TAP} onClick={() => setAssistantOpen(true)}>
            <Sparkles aria-hidden="true" className="size-3.5 text-primary" />
            Ask Assistant
          </Button>
          <Button variant="glass" size="sm" className={CI_TAP} onClick={() => onEdit(job)}>
            <Pencil aria-hidden="true" className="size-3.5" />
            Edit job
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button ref={actionsTrigger} variant="ghost" size="icon" className={CI_TAP} aria-label="More job actions">
                <MoreHorizontal aria-hidden="true" className="size-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52" onCloseAutoFocus={() => {
              if (deleteAfterMenuClose.current) {
                deleteAfterMenuClose.current = false;
                onRequestDelete(job, actionsTrigger.current);
              }
            }}>
              <DropdownMenuSub>
                <DropdownMenuSubTrigger>Mover para…</DropdownMenuSubTrigger>
                <DropdownMenuPortal>
                  <DropdownMenuSubContent>
                    {targetStatuses.map((status) => (
                      <DropdownMenuItem key={status} onSelect={() => void onMoveStatus(job.id, status)}>
                        <ArrowRight aria-hidden="true" className="size-3.5 text-muted-foreground" />
                        {statusLabel(status)}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuSubContent>
                </DropdownMenuPortal>
              </DropdownMenuSub>
              <DropdownMenuSeparator />
              <DropdownMenuItem className="text-destructive" onSelect={() => { deleteAfterMenuClose.current = true; }}>
                <Trash2 aria-hidden="true" className="size-3.5" />
                Delete job
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="grid min-w-0 gap-5 lg:col-start-1">
          <PostApplyOutreachCard
            job={job}
            profile={profile}
            onSaveContact={onSaveHiringContact ? (contact) => onSaveHiringContact(job.id, contact) : undefined}
          />
          <ApplicationQualityCard
            job={job}
            cvText={activeCvText}
            letterText={activeLetterText}
            repeatMatches={repeatMatches}
          />
          {onSavePlaybook && (
            <HrScreenPlaybookCard
              job={job}
              profileState={profileState ?? undefined}
              onSavePlaybook={(playbook) => onSavePlaybook(job.id, playbook)}
            />
          )}
          <InterviewDrillCard
            job={job}
            evidence={profileState?.evidence}
            onPracticeWithAi={(prompt) => {
              setAssistantDraftPrompt(prompt);
              setAssistantOpen(true);
            }}
          />
          <Card role="region" aria-labelledby="job-description-title" className="min-w-0">
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle id="job-description-title" aria-level={2}>Job description</CardTitle>
                {job.jobSummary && (
                  <div className="inline-flex rounded-lg border border-hairline bg-surface-elevated/60 p-0.5 text-xs" role="tablist" aria-label="Job description view">
                    <button
                      type="button"
                      role="tab"
                      aria-selected={jdView === 'summary'}
                      onClick={() => setJdView('summary')}
                      className={`rounded-md px-2 py-1 font-medium transition-colors ${jdView === 'summary' ? 'bg-primary/20 text-foreground' : 'text-muted-foreground hover:text-foreground'}`}
                    >
                      Summary
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={jdView === 'full'}
                      onClick={() => setJdView('full')}
                      className={`rounded-md px-2 py-1 font-medium transition-colors ${jdView === 'full' ? 'bg-primary/20 text-foreground' : 'text-muted-foreground hover:text-foreground'}`}
                    >
                      Original
                    </button>
                  </div>
                )}
              </div>
              {job.jobDescription.trim() && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {(jdView === 'full' || !job.jobSummary) && (
                    <ReadAloudButton
                      text={job.jobDescription}
                      label="Read full job description aloud"
                    />
                  )}
                  {onSummarizeJob && (
                    <Button
                      type="button"
                      size="sm"
                      variant={job.jobSummary ? 'ghost' : 'glass-accent'}
                      disabled={summarizing}
                      onClick={async () => {
                        setSummarizing(true);
                        setSummaryError(null);
                        const startedAt = Date.now();
                        try {
                          await onSummarizeJob(job.id);
                          await ensureMinDuration(startedAt, 820);
                          setJdView('summary');
                        } catch (error) {
                          setSummaryError(error instanceof Error ? error.message : 'Could not summarize this job description.');
                        } finally {
                          setSummarizing(false);
                        }
                      }}
                      className="h-8 gap-1.5 px-2.5 text-xs"
                    >
                      {job.jobSummary ? (
                        <RefreshCw className={`size-3.5 ${summarizing ? 'animate-spin' : ''}`} aria-hidden="true" />
                      ) : (
                        <Sparkles className="size-3.5" aria-hidden="true" />
                      )}
                      <span>{summarizing ? 'Summarizing…' : job.jobSummary ? 'Refresh summary' : 'Summarize'}</span>
                    </Button>
                  )}
                </div>
              )}
            </CardHeader>
            <CardContent className="grid gap-4">
              {summaryError && (
                <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                  {summaryError}
                </p>
              )}
              {summarizing ? (
                <AiCookingStatus
                  steps={[
                    'Scanning job requirements & stack…',
                    'Extracting responsibilities & watchouts…',
                    'Structuring executive summary…',
                  ]}
                  stepIntervalMs={280}
                />
              ) : job.jobDescription.trim() ? (
                jdView === 'summary' && job.jobSummary ? (
                  <div className="grid max-w-[75ch] gap-4 text-sm leading-relaxed text-foreground">
                    {job.jobSummary.split(/\n{2,}/).map((block, index) => {
                      const [heading, ...rest] = block.split('\n');
                      const isSection = rest.length > 0 && heading.length <= 45;
                      const bodyText = isSection ? rest.join('\n') : block;
                      return (
                        <div key={index} className="grid gap-1.5">
                          {isSection ? (
                            <>
                              <div className="flex items-center gap-1.5">
                                <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                                  {heading}
                                </h3>
                                <ReadAloudButton
                                  text={`${heading}. ${bodyText}`}
                                  label={`Listen to ${heading}`}
                                  iconOnly
                                />
                              </div>
                              <div className="whitespace-pre-line">{bodyText}</div>
                            </>
                          ) : (
                            <div className="whitespace-pre-line">{block}</div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <>
                    <p className="ci-jd-body max-w-[75ch] text-sm text-foreground">{job.jobDescription}</p>
                    <JobDescriptionTranslation text={job.jobDescription} />
                  </>
                )
              ) : (
                <EmptyState className="p-4 md:p-5" title="No description recorded" />
              )}
            </CardContent>
          </Card>
        </div>

        <div className="grid min-w-0 gap-5 lg:col-start-2">
          {(() => {
            const isInProgress = job.status !== 'Para avaliar' && job.status !== 'Rejeitada';
            const stageHistoryCard = (
              <Card role="region" aria-labelledby="job-history-title" className="min-w-0">
                <CardHeader>
                  <CardTitle id="job-history-title" aria-level={2}>Stage history</CardTitle>
                </CardHeader>
                <CardContent>
                  {job.statusEvents.length !== 0 ? (
                    <TooltipProvider>
                      <ActivityLog
                        role="list"
                        aria-label="Job stage history"
                        className="[&_.h-8]:h-auto [&_.h-8]:py-2 [&_.truncate]:whitespace-normal [&_.truncate]:[overflow-wrap:anywhere] [&_div>time]:hidden"
                        entries={job.statusEvents.map((event) => ({
                          id: event.id,
                          timestamp: event.occurredAt,
                          message: (
                            <span role="listitem" className="grid gap-1">
                              <span>
                                {event.fromStatus && <>{statusLabel(event.fromStatus)} <span aria-hidden="true">→</span><span className="sr-only"> to </span> </>}
                                <strong>{statusLabel(event.toStatus)}</strong>
                              </span>
                              <time dateTime={event.occurredAt} className="text-muted-foreground">{formatDateTime(event.occurredAt)}</time>
                              {event.note && <span className="text-muted-foreground">{event.note}</span>}
                            </span>
                          ),
                        }))}
                      />
                    </TooltipProvider>
                  ) : <EmptyState className="p-4 md:p-5" title="No stage changes recorded" />}
                </CardContent>
              </Card>
            );
            const analysisSection = analysis ? (
              <section
                ref={analysisPanelRef}
                id="analysis-panel"
                tabIndex={-1}
                aria-label="Resume analysis"
                className="flex min-w-0 flex-col gap-5 outline-none"
              >
                {analysis}
              </section>
            ) : (
              <div className="min-w-0">
                <JobPreferenceMatch job={job} profile={profile} />
              </div>
            );
            return isInProgress ? (
              <>
                {stageHistoryCard}
                {analysisSection}
              </>
            ) : (
              <>
                {analysisSection}
                {stageHistoryCard}
              </>
            );
          })()}
        </div>
      </div>

      <InterviewPrepPrototypeSlot />
      <ApplicationAssistantPanel
        job={job}
        open={assistantOpen}
        onOpenChange={setAssistantOpen}
        draftPrompt={assistantDraftPrompt}
        onDraftPromptConsumed={() => setAssistantDraftPrompt(null)}
      />
    </main>
  );
}
