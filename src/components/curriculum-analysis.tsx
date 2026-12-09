import * as React from 'react';
import {
  Badge, Banner, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, EmptyState,
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue, Textarea,
} from '@personal-platform/ui';
import {
  cvFromLibrary, initialCvSelection, noneSelection, pasted, pdfSelection, selectedValue,
} from '../domain/curriculum-selection.ts';
import { availableDocumentVersions } from '../domain/grader/document-versions.ts';
import { evaluateDocuments } from '../domain/grader/scorer.ts';
import type { DocumentKind, EvaluationInput, EvaluationRepository, EvaluationSnapshot, GraderInput, GraderReport } from '../domain/grader/schema.ts';
import type { PdfExtraction, PdfExtractorPort } from '../domain/pdf/contract.ts';
import type { DocumentVersion, Profile, ProfileRepository } from '../domain/profile.ts';
import type { JobApplication } from '../domain/types.ts';
import { AnalysisResult } from './analysis-result.tsx';
import { AnalysisResultModal } from './analysis-result-modal.tsx';
import { DimensionList, SnapshotComparison, documentKinds, documentLabels, formatBandLabel, formatScore } from './analysis-report.tsx';
import { JobPreferenceMatchContent } from './job-preference-match.tsx';
import { PdfField } from './pdf-field.tsx';

type Selection = Record<DocumentKind, string>;

export function CurriculumAnalysis({ job, profile, preferenceProfile, evaluations, pdfExtractor, jobLocked = false }: {
  job?: JobApplication;
  profile?: ProfileRepository;
  preferenceProfile?: Profile;
  evaluations?: EvaluationRepository;
  pdfExtractor?: PdfExtractorPort;
  jobLocked?: boolean;
}) {
  const formId = React.useId();
  const resultHeading = React.useRef<HTMLHeadingElement>(null);
  const stepHeading = React.useRef<HTMLHeadingElement>(null);
  const errorSummary = React.useRef<HTMLDivElement>(null);
  const shouldFocusStep = React.useRef(false);
  const [step, setStep] = React.useState<'documents' | 'description'>('documents');
  const [jd, setJd] = React.useState(job?.jobDescription ?? '');
  const [versions, setVersions] = React.useState<DocumentVersion[]>([]);
  const [selection, setSelection] = React.useState<Selection>({ cv: initialCvSelection(), letter: '' });
  const cvChanged = React.useRef(false);
  const [texts, setTexts] = React.useState<Selection>({ cv: '', letter: '' });
  const [pdfs, setPdfs] = React.useState<Partial<Record<DocumentKind, PdfExtraction>>>({});
  const [pdfBusy, setPdfBusy] = React.useState({ cv: false, letter: false });
  const [result, setResult] = React.useState<{ report: GraderReport; request: EvaluationInput } | null>(null);
  const [modalOpen, setModalOpen] = React.useState(false);
  const [libraryLoaded, setLibraryLoaded] = React.useState(!profile);
  const [snapshots, setSnapshots] = React.useState<EvaluationSnapshot[]>([]);
  const [formError, setFormError] = React.useState<{ message: string } | null>(null);
  const [libraryError, setLibraryError] = React.useState('');
  const [historyError, setHistoryError] = React.useState('');
  const [historyLoading, setHistoryLoading] = React.useState(Boolean(job && evaluations));
  const [dirty, setDirty] = React.useState(false);
  const [saved, setSaved] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const linkedJob = jobLocked && Boolean(job);
  const description = linkedJob && job ? job.jobDescription : jd;

  React.useEffect(() => {
    let canceled = false;
    if (!profile) {
      setLibraryLoaded(true);
      return;
    }
    profile.read().then(state => {
      if (canceled) return;
      setVersions(availableDocumentVersions(state));
      const cv = cvFromLibrary(state, cvChanged.current);
      if (cv) setSelection(current => ({ ...current, cv }));
    })
      .catch(() => { if (!canceled) setLibraryError('Could not load the library. You can still paste the text.'); })
      .finally(() => { if (!canceled) setLibraryLoaded(true); });
    return () => { canceled = true; };
  }, [profile]);
  React.useEffect(() => {
    let canceled = false;
    if (job && evaluations) {
      evaluations.list(job.id).then(rows => { if (!canceled) setSnapshots(rows); })
        .catch(() => { if (!canceled) setHistoryError('Could not load saved analyses.'); })
        .finally(() => { if (!canceled) setHistoryLoading(false); });
    }
    return () => { canceled = true; };
  }, [job?.id, evaluations]);

  React.useEffect(() => {
    if (!linkedJob && result) resultHeading.current?.focus();
  }, [linkedJob, result]);

  React.useEffect(() => {
    if (!linkedJob || !job || !libraryLoaded || pdfBusy.cv || pdfBusy.letter) return;
    if (!selection.cv && !selection.letter) {
      setResult(null);
      setFormError({ message: 'Save a resume in Documents or select one below to see the analysis.' });
      return;
    }
    const documents: Partial<Record<DocumentKind, string>> = {};
    const sources: NonNullable<GraderInput['sources']> = {};
    const request: EvaluationInput = { jobDescription: description, documents: {} };
    for (const kind of documentKinds) {
      const value = selection[kind];
      if (!value) continue;
      if (value === pasted) {
        if (!texts[kind].trim()) {
          setResult(null);
          setFormError({ message: kind === 'cv' ? 'Paste the resume text or choose a saved version.' : 'Paste the cover letter text or choose a saved version.' });
          return;
        }
        documents[kind] = texts[kind];
        request.documents[kind] = { text: texts[kind] };
      } else if (value === pdfSelection) {
        const file = pdfs[kind];
        if (!file) {
          setResult(null);
          setFormError({ message: `Choose a PDF for ${documentLabels[kind].toLowerCase()} or select a saved version.` });
          return;
        }
        documents[kind] = file.text;
        sources[kind] = 'pdf';
        request.documents[kind] = { text: file.text, sourceKind: 'pdf' };
      } else {
        const version = versions.find(item => item.id === value && item.kind === kind);
        if (!version) {
          setResult(null);
          setFormError({ message: 'Save a resume in Documents or select one below to see the analysis.' });
          return;
        }
        documents[kind] = version.text;
        sources[kind] = version.sourceKind;
        request.documents[kind] = { versionId: version.id };
      }
    }
    const outcome = evaluateDocuments({ jobDescription: description, company: job.company, role: job.role, documents, sources });
    if (!outcome.ok) {
      setResult(null);
      setFormError({ message: outcome.message });
      return;
    }
    setFormError(null);
    setSaved(false);
    setDirty(false);
    setResult({ report: outcome.report, request });
  }, [
    linkedJob, job?.id, job?.company, job?.role, description, libraryLoaded,
    selection.cv, selection.letter, versions, texts.cv, texts.letter, pdfs.cv, pdfs.letter,
    pdfBusy.cv, pdfBusy.letter,
  ]);

  React.useEffect(() => {
    if (shouldFocusStep.current) {
      shouldFocusStep.current = false;
      stepHeading.current?.focus();
    }
  }, [step]);

  React.useEffect(() => {
    if (formError) errorSummary.current?.focus();
  }, [formError]);

  function goToStep(next: typeof step) {
    setFormError(null);
    if (step === next) {
      stepHeading.current?.focus();
      return;
    }
    shouldFocusStep.current = true;
    setStep(next);
  }

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || pdfBusy.cv || pdfBusy.letter) return;
    if (!selection.cv && !selection.letter) {
      setFormError({ message: 'Choose a saved version or paste the resume or cover letter text.' });
      return;
    }
    const documents: Partial<Record<DocumentKind, string>> = {};
    const sources: NonNullable<GraderInput['sources']> = {};
    const request: EvaluationInput = { jobDescription: description, documents: {} };
    for (const kind of documentKinds) {
      const value = selection[kind];
      if (!value) continue;
      if (value === pasted) {
        if (!texts[kind].trim()) {
          setFormError({ message: kind === 'cv' ? 'Paste the resume text or choose another option.' : 'Paste the cover letter text or choose another option.' });
          return;
        }
        documents[kind] = texts[kind];
        request.documents[kind] = { text: texts[kind] };
      } else if (value === pdfSelection) {
        const file = pdfs[kind];
        if (!file) {
          setFormError({ message: `Choose a PDF for ${documentLabels[kind].toLowerCase()} or select “Paste text”.` });
          return;
        }
        documents[kind] = file.text;
        sources[kind] = 'pdf';
        request.documents[kind] = { text: file.text, sourceKind: 'pdf' };
      } else {
        const version = versions.find(item => item.id === value && item.kind === kind);
        if (!version) {
          setFormError({ message: 'The selected document is not available. Choose another or paste the text.' });
          return;
        }
        documents[kind] = version.text;
        sources[kind] = version.sourceKind;
        request.documents[kind] = { versionId: version.id };
      }
    }
    if (!linkedJob && step === 'documents') {
      goToStep('description');
      return;
    }
    const outcome = evaluateDocuments({ jobDescription: description, company: job?.company, role: job?.role, documents, sources });
    if (!outcome.ok) {
      setFormError({ message: outcome.message });
      return;
    }
    setFormError(null);
    setSaved(false);
    setDirty(false);
    setResult({ report: outcome.report, request });
  }

  async function save() {
    if (!job || !evaluations || !result) return;
    setSaving(true);
    setHistoryError('');
    try {
      const snapshot = await evaluations.add(job.id, result.request);
      setSnapshots(current => [snapshot, ...current.filter(row => row.id !== snapshot.id)]);
      setSaved(true);
    } catch (error) {
      setHistoryError(error instanceof Error ? error.message : 'Could not save the analysis. The result remains on this screen. Try saving again.');
    } finally {
      setSaving(false);
    }
  }

  const analyzeLabel = `${selection.cv && selection.letter
    ? 'Analyze resume and cover letter'
     : selection.cv ? 'Analyze resume'
     : selection.letter ? 'Analyze cover letter'
     : 'Analyze'}${linkedJob ? ' with this job' : ''}`;
  const scannedKinds = result ? documentKinds.filter(kind => result.report.documents[kind]?.document_diagnostics.extractionQuality === 'pdf_without_text') : [];
  const resultProps = result ? {
    report: result.report,
    company: job?.company,
    role: job?.role,
    dirty,
    saving,
    saved,
    historyLoading,
    error: linkedJob ? historyError : undefined,
    onSave: job && evaluations ? () => void save() : undefined,
    onPasteText: () => {
      setSelection(current => ({ ...current, ...Object.fromEntries(scannedKinds.map(kind => [kind, pasted])) }));
      setDirty(true);
      if (!linkedJob) goToStep('documents');
    },
    headingRef: resultHeading,
  } : null;
  const primaryDocReport = result?.report.documents.cv ?? result?.report.documents.letter ?? null;
  const matchedSkills = primaryDocReport?.skills_and_requirements.matched ?? [];
  const missingSkills = primaryDocReport?.skills_and_requirements.missingFromDocument ?? [];
  const totalSkills = matchedSkills.length + missingSkills.length;
  const selectedCvLabel = versions.find(v => v.id === selection.cv)?.title;

  const documentSelectors = (
    <div className={job && !linkedJob ? 'grid items-start gap-4 md:grid-cols-2' : 'grid gap-4'}>
      {documentKinds.map(kind => (
        <div key={kind} className="grid grid-cols-1 gap-2">
          <label id={`${formId}-${kind}-label`} htmlFor={`${formId}-${kind}`}>
            {kind === 'letter' ? 'Cover letter (optional)' : 'Resume'}
          </label>
          <Select
            value={selection[kind] || noneSelection}
            onValueChange={(next) => {
              const value = selectedValue(next);
              if (value === undefined) return;
              if (kind === 'cv') cvChanged.current = true;
              setSelection(current => ({ ...current, [kind]: value }));
              if (value !== pdfSelection) setPdfs(current => ({ ...current, [kind]: undefined }));
              setDirty(true);
            }}
          >
            <SelectTrigger id={`${formId}-${kind}`} aria-labelledby={`${formId}-${kind}-label`}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={noneSelection}>Do not include</SelectItem>
              <SelectItem value={pasted}>Paste text</SelectItem>
              {pdfExtractor && <SelectItem value={pdfSelection}>Upload PDF</SelectItem>}
              {versions.filter(version => version.kind === kind).map(version => (
                <SelectItem key={version.id} value={version.id}>{version.title} · version {version.version}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          {selection[kind] === pasted && <>
            <label htmlFor={`${formId}-${kind}-text`}>Text {kind === 'cv' ? 'of resume' : 'of cover letter'}</label>
            <Textarea id={`${formId}-${kind}-text`} value={texts[kind]} onChange={event => {
              if (kind === 'cv') cvChanged.current = true;
              const value = event.target.value;
              setTexts(current => ({ ...current, [kind]: value }));
              setDirty(true);
            }} maxLength={50_000} rows={7} />
          </>}
          {selection[kind] === pdfSelection && pdfExtractor && (
            <PdfField extractor={pdfExtractor} label={`PDF · ${documentLabels[kind]}`}
              onBusyChange={busy => setPdfBusy(current => ({ ...current, [kind]: busy }))}
              onExtract={file => {
                setPdfs(current => ({ ...current, [kind]: file ?? undefined }));
                setDirty(true);
                if (file) setFormError(null);
              }}
            />
          )}
        </div>
      ))}
    </div>
  );

  if (linkedJob && job) {
    return (
      <Card>
        <CardHeader className="gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle aria-level={2}>Resume analysis</CardTitle>
            {result?.report.score.band && (
              <Badge variant="secondary">{formatBandLabel(result.report.score.band)}</Badge>
            )}
          </div>
          <CardDescription className="[overflow-wrap:anywhere]">
            {job.role} · {job.company}
            {selectedCvLabel ? ` · ${selectedCvLabel}` : ''}
          </CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-4">
          {libraryError && <Banner variant="warning">{libraryError}</Banner>}
          {!libraryLoaded ? (
            <p className="text-sm text-muted-foreground" role="status">Analyzing resume against this job…</p>
          ) : result ? (
            <>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="text-3xl font-semibold tabular-nums text-emerald-400">
                  {result.report.score.overall !== null ? formatScore(result.report.score.overall) : '—'}
                  <span className="ml-1 text-sm font-normal text-muted-foreground">/ 100</span>
                </p>
                {totalSkills > 0 && (
                  <span className="text-xs text-muted-foreground">
                    {matchedSkills.length} of {totalSkills} requirements matched
                  </span>
                )}
              </div>

              <DimensionList dimensions={result.report.score.dimensions} className="grid-cols-1 gap-2.5" />

              {missingSkills.length > 0 ? (
                <p className="text-xs text-muted-foreground">
                  <span className="font-medium text-foreground">Missing:</span>{' '}
                  {missingSkills.slice(0, 6).map(item => item.canonical_term).join(', ')}
                  {missingSkills.length > 6 ? ` +${missingSkills.length - 6}` : ''}
                </p>
              ) : totalSkills > 0 ? (
                <p className="text-xs text-emerald-400">All recognized job requirements covered.</p>
              ) : null}

              <Button type="button" variant="glass-accent" onClick={() => setModalOpen(true)}>
                View full analysis
              </Button>
            </>
          ) : formError ? (
            <Banner variant="warning" dismissible={false}>
              {formError.message}
            </Banner>
          ) : null}

          <details className="rounded-xl border border-hairline bg-surface-elevated/40 px-3 py-2 text-sm">
            <summary className="cursor-pointer select-none font-medium text-muted-foreground hover:text-foreground">
              Change documents
            </summary>
            <div className="mt-3 grid gap-3">
              {documentSelectors}
            </div>
          </details>

          <div className="border-t border-hairline pt-4">
            <JobPreferenceMatchContent job={job} profile={preferenceProfile} />
          </div>

          {modalOpen && result && resultProps && (
            <AnalysisResultModal open onOpenChange={setModalOpen} {...resultProps} />
          )}
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle aria-level={job ? 2 : undefined}>Resume analysis</CardTitle>
        <CardDescription>Compare your resume, cover letter, or both with the job description.</CardDescription>
      </CardHeader>
      <CardContent className="grid grid-cols-1 gap-6">
        {libraryError && <Banner variant="warning">{libraryError}</Banner>}
        <form className="grid grid-cols-1 gap-4" onSubmit={submit}>
          <h2 ref={stepHeading} tabIndex={-1} className="text-base font-semibold">
            {step === 'documents' ? 'Step 1 of 2 · Documents' : 'Step 2 of 2 · Job description'}
          </h2>
          <div hidden={step !== 'documents'}>
            {documentSelectors}
          </div>
          {step === 'description' && (
            <div className="grid grid-cols-1 gap-1">
              <label htmlFor={`${formId}-jd`}>Job description</label>
              <Textarea
                id={`${formId}-jd`}
                value={description}
                onChange={event => { setJd(event.target.value); setDirty(true); }}
                maxLength={50_000}
                rows={5}
              />
            </div>
          )}
          {formError && (
            <Banner
              variant="danger"
              role="alert"
              aria-live="assertive"
              tabIndex={-1}
              ref={errorSummary}
              dismissible={false}
              className="focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              {formError.message}
            </Banner>
          )}
          <div className="flex flex-wrap gap-2">
            {step === 'description' && (
              <Button type="button" variant="ghost" onClick={() => goToStep('documents')}>Back to documents</Button>
            )}
            <Button type="submit" variant="glass-accent" disabled={saving || pdfBusy.cv || pdfBusy.letter}>
              {step === 'documents' ? 'Continue to job description' : analyzeLabel}
            </Button>
          </div>
        </form>
        {result && resultProps && <AnalysisResult {...resultProps} />}
        {job && evaluations && <section className="grid grid-cols-1 gap-3 border-t border-hairline pt-4" aria-label="Analysis history">
          <h2 className="text-lg font-semibold">Analysis history</h2>
          {historyError && <div role="alert">{historyError}</div>}
          {historyLoading
            ? <p role="status">Loading history…</p>
            : historyError ? null : snapshots.length
              ? <SnapshotComparison snapshots={snapshots} />
              : <EmptyState className="p-4 md:p-5" title="No saved analysis for this job." />}
        </section>}
      </CardContent>
    </Card>
  );
}
