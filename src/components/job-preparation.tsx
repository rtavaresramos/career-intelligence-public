import { Accordion, AccordionContent, AccordionItem, AccordionTrigger, Badge, Banner, Button, Card, CardContent, CardHeader, CardTitle, ProgressBar } from '@personal-platform/ui';
import { Download, Loader2 } from 'lucide-react';
import * as React from 'react';
import { isPreparationStatus, type PreparationAction } from '../domain/application-preparation.ts';
import { startPreparedDownload, type DownloadFormat } from '../domain/prepared-downloads.ts';
import { prepareDocuments, preparedText, RESUME_DOWNLOAD_MINIMUM, resumeReady, type PreparationDraft, type PreparedDocument } from '../domain/prepared-documents.ts';
import type { ProfileRepository } from '../domain/profile.ts';
import { formatDateTime, type JobApplication } from '../domain/types.ts';
import { DimensionList } from './analysis-report.tsx';
import { CurriculumPreview } from './curriculum-preview.tsx';

export interface JobPreparationProps {
  job: JobApplication;
  profile: ProfileRepository;
  optimizeResume?: (id: string) => Promise<PreparationDraft | null>;
  onTransition(action: PreparationAction): Promise<void>;
  onSaveDraft?: (draft: PreparationDraft) => Promise<void>;
}

const number = new Intl.NumberFormat('en', { maximumFractionDigits: 2 });

export function JobPreparation({ job, profile, optimizeResume, onTransition, onSaveDraft }: JobPreparationProps) {
  const [draft, setDraft] = React.useState<PreparationDraft | undefined>(() => job.preparedDraft ?? undefined);
  const [error, setError] = React.useState('');
  const [notice, setNotice] = React.useState('');
  const [busy, setBusy] = React.useState('');
  const reportHeading = React.useRef<HTMLHeadingElement>(null);
  const confirmation = React.useRef<HTMLParagraphElement>(null);
  const focusConfirmation = React.useRef(false);
  const justGenerated = React.useRef(false);

  React.useEffect(() => {
    setDraft(job.preparedDraft ?? undefined);
  }, [job.id, job.preparedDraft]);

  React.useEffect(() => {
    if (draft && justGenerated.current) {
      justGenerated.current = false;
      reportHeading.current?.focus();
    }
  }, [draft]);

  React.useEffect(() => {
    if (job.appliedAt && focusConfirmation.current) {
      focusConfirmation.current = false;
      confirmation.current?.focus();
    }
  }, [job.appliedAt]);

  if (job.status !== 'Em preparo' && !isPreparationStatus(job.status) && !job.downloadedAt) return null;
  const canGenerate = job.status === 'Em preparo' || Boolean(job.downloadedAt || job.appliedAt);
  const canConfirm = job.status === 'Aguardando confirmação' && Boolean(job.downloadedAt) && !job.appliedAt;

  const score = draft?.resumeReport.score.overall ?? null;
  const canDownload = resumeReady(score);

  async function run(action: string, task: () => Promise<void>) {
    if (busy) return;
    setBusy(action);
    setError('');
    setNotice('');
    try {
      await task();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not finish. Try again.');
    } finally {
      setBusy('');
    }
  }

  function download(document: PreparedDocument, format: DownloadFormat) {
    if (!canDownload) return;
    void run(`${document.kind}-${format}`, async () => {
      await startPreparedDownload(document, format, { role: job.role, company: job.company });
      try {
        await onTransition('download');
      } catch {
        throw new Error('The download started, but could not be recorded. Download again to try registering.');
      }
      setNotice(job.appliedAt ? 'Download started.' : 'Download started. Submit your application through the job listing and confirm it here.');
    });
  }

  return (
    <Card>
      <CardHeader><CardTitle className="text-lg">Prepare application</CardTitle></CardHeader>
      <CardContent className="grid min-w-0 gap-4">
        {error && <Banner variant="danger" dismissible={false}>{error}</Banner>}
        {notice && <p role="status">{notice}</p>}
        {job.downloadedAt && <p>First download on {formatDateTime(job.downloadedAt)}.</p>}
        {canConfirm && (
          <div className="space-y-2 rounded-xl border border-primary/30 bg-primary/5 p-3">
            <p className="text-sm">Confirm after submitting your application through the job listing.</p>
            <Button variant="glass-accent" disabled={Boolean(busy)} optimisticStatus={busy === 'confirm' ? 'pending' : 'idle'} onClick={() => void run('confirm', async () => {
              focusConfirmation.current = true;
              try {
                await onTransition('confirm');
              } catch (failure) {
                focusConfirmation.current = false;
                throw failure;
              }
            })}>Confirm application submitted</Button>
          </div>
        )}
        {job.appliedAt && (
          <p ref={confirmation} role="status" tabIndex={-1}>
            Submission recorded in job history on {formatDateTime(job.appliedAt)}.
          </p>
        )}
        {!canGenerate && <p>Move the job to In preparation to prepare documents.</p>}
        {canGenerate && (
          <div className="grid gap-2">
            <p className="text-sm text-muted-foreground">The resume uses the primary version and evidence related to the job. The cover letter uses the primary version and fills in the job details, when available.</p>
            <div>
              <Button disabled={Boolean(busy)} optimisticStatus={busy === 'generate' ? 'pending' : 'idle'} onClick={() => void run('generate', async () => {
                const nextDraft = prepareDocuments(job, await profile.read());
                justGenerated.current = true;
                setDraft(nextDraft);
                await onSaveDraft?.(nextDraft);
              })}>{draft ? 'Regenerate documents' : 'Prepare documents'}</Button>
            </div>
          </div>
        )}

        {draft && canGenerate && (
          <section aria-labelledby="ci-preparation-report" className="grid gap-3">
            <h3 id="ci-preparation-report" ref={reportHeading} tabIndex={-1} className="font-semibold">Resume match</h3>
            <div className="grid min-w-0 gap-3 border-b border-hairline pb-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                {score !== null && (
                  <p className="flex items-baseline gap-1 font-display tabular-nums">
                    <strong className="text-3xl font-semibold">{number.format(score)}</strong>
                    <span className="text-sm text-muted-foreground">/ 100</span>
                  </p>
                )}
                <Badge variant="secondary">{canDownload ? 'Download available' : 'Download locked'}</Badge>
              </div>
              {score !== null && (
                <ProgressBar value={score} aria-label="Resume match"
                  aria-valuetext={`${number.format(score)} out of 100`} />
              )}
              <p className="text-xs text-muted-foreground">Career Intelligence scores the resume text against this job. Downloads require {RESUME_DOWNLOAD_MINIMUM}/100.</p>
            </div>
            {score === null && <p>Add specific requirements to the job description and prepare the documents again.</p>}
            {score !== null && optimizeResume && (
              <div>
                <Button disabled={Boolean(busy)} optimisticStatus={busy === 'optimize' ? 'pending' : 'idle'}
                  onClick={() => void run('optimize', async () => {
                    const improved = await optimizeResume(job.id);
                    const improvedScore = improved?.resumeReport.score.overall ?? null;
                    if (improved && improvedScore !== null && improvedScore >= score) {
                      justGenerated.current = true;
                      setDraft(improved);
                      await onSaveDraft?.(improved);
                      setNotice(improvedScore > score
                        ? `Application draft updated. Resume match improved from ${number.format(score)} to ${number.format(improvedScore)} out of 100.`
                        : preparedText(improved.documents.cv) === preparedText(draft.documents.cv)
                          ? `Cover letter updated. Resume match remains at ${number.format(score)}/100.`
                          : `Application draft updated. Resume match is ${number.format(score)}/100.`);
                    } else {
                      setNotice(`The current draft scored ${number.format(score)}/100 and was kept. Review the criteria below for the remaining gaps.`);
                    }
                  })}>{busy === 'optimize' ? 'Tailoring application…' : 'Tailor with AI'}</Button>
                <p className="mt-2 text-xs text-muted-foreground">
                  Tailors your resume and cover letter using your configured AI provider (local Ollama or OpenAI) and Hybrid RAG knowledge base. Contact lines stay local.
                </p>
              </div>
            )}
            <section className="grid min-w-0 gap-3" aria-labelledby="ci-preparation-criteria">
              <h4 id="ci-preparation-criteria" className="text-sm font-semibold">Score by criterion</h4>
              <DimensionList dimensions={draft.resumeReport.score.dimensions} className="grid-cols-1" />
              {draft.resumeReport.skills_and_requirements.missingFromDocument.length > 0 && (
                <p className="text-sm text-muted-foreground">
                  Job skills missing from this resume: {draft.resumeReport.skills_and_requirements.missingFromDocument.map(skill => skill.canonical_term).join(', ')}.
                </p>
              )}
            </section>
            <Accordion type="single" collapsible>
              {Object.values(draft.documents).map(document => {
                const report = document.kind === 'cv' ? draft.resumeReport : draft.report.documents.letter;
                const docScore = report?.score.overall ?? null;
                const changes = document.changes ?? [];
                const reviewItems = report?.checklist.filter(item => item.status === 'review' && item.remediation) ?? [];
                return (
                  <AccordionItem key={document.kind} value={document.kind}>
                    <AccordionTrigger>
                      <span className="flex flex-1 items-center justify-between gap-2 pr-2">
                        <span>{document.title} — changes &amp; review</span>
                        {docScore !== null && (
                          <Badge variant="secondary" className="tabular-nums">
                            {number.format(docScore)} / 100
                          </Badge>
                        )}
                      </span>
                    </AccordionTrigger>
                    <AccordionContent className="grid gap-3 text-sm">
                      <p className="text-xs text-muted-foreground">
                        Source: {document.parts.map(part => part.origin).join(' · ')}
                      </p>

                      {report && (
                        <div className="grid gap-2">
                          <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                            Individual score breakdown
                          </h4>
                          <DimensionList dimensions={report.score.dimensions} className="grid-cols-1" />
                        </div>
                      )}

                      <div className="grid gap-2">
                        <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                          Adjustments &amp; tailored changes ({changes.length})
                        </h4>
                        {changes.length > 0 ? (
                          <ul className="grid gap-2">
                            {changes.map((change, index) => (
                              <li key={`${change.label}-${index}`} className="grid gap-1 rounded-md border border-hairline bg-muted/20 p-2.5 text-xs">
                                <span className="font-semibold text-foreground">{change.label}</span>
                                {change.before && (
                                  <p className="text-muted-foreground line-through opacity-75">
                                    {change.before}
                                  </p>
                                )}
                                <p className="text-foreground">{change.after}</p>
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <p className="text-xs text-muted-foreground">
                            Using base document with no line rewrites yet. Click Tailor with AI to adapt bullets and paragraphs for this job.
                          </p>
                        )}
                      </div>

                      {reviewItems.length > 0 && (
                        <div className="grid gap-1.5">
                          <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                            Remaining review items
                          </h4>
                          <ul className="grid list-disc gap-1.5 pl-5 text-xs text-muted-foreground">
                            {reviewItems.map(item => (
                              <li key={item.id}>{item.observed} {item.remediation}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </AccordionContent>
                  </AccordionItem>
                );
              })}
            </Accordion>
            <div className="flex flex-wrap items-center gap-3">
              <div className="inline-flex items-center gap-1">
                <CurriculumPreview document={draft.documents.cv} triggerLabel="View resume preview" />
                {canDownload && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={Boolean(busy)}
                    onClick={() => download(draft.documents.cv, 'pdf')}
                    aria-label="Download resume as PDF"
                    title="Download resume as PDF"
                    className="size-8 p-0"
                  >
                    {busy === 'cv-pdf' ? (
                      <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <Download className="size-4" aria-hidden="true" />
                    )}
                  </Button>
                )}
              </div>
              {draft.documents.letter && (
                <div className="inline-flex items-center gap-1">
                  <CurriculumPreview document={draft.documents.letter} triggerLabel="View cover letter preview" />
                  {canDownload && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={Boolean(busy)}
                      onClick={() => download(draft.documents.letter!, 'pdf')}
                      aria-label="Download cover letter as PDF"
                      title="Download cover letter as PDF"
                      className="size-8 p-0"
                    >
                      {busy === 'letter-pdf' ? (
                        <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                      ) : (
                        <Download className="size-4" aria-hidden="true" />
                      )}
                    </Button>
                  )}
                </div>
              )}
            </div>
            {canDownload && !draft.documents.letter && <p className="text-sm text-muted-foreground">To download a cover letter, save a cover letter and set it as primary in Profile → Resumes and cover letters.</p>}
          </section>
        )}
      </CardContent>
    </Card>
  );
}
