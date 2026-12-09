import * as React from 'react';
import { Badge, Banner, Button } from '@personal-platform/ui';
import type { GraderReport } from '../domain/grader/schema.ts';
import { AnalysisExportActions } from './analysis-export-actions.tsx';
import { DimensionList, DocumentResult, documentKinds, documentLabels, formatBandLabel, formatScore } from './analysis-report.tsx';

export interface AnalysisResultProps {
  report: GraderReport;
  company?: string;
  role?: string;
  dirty: boolean;
  saving: boolean;
  saved: boolean;
  historyLoading: boolean;
  error?: string;
  onSave?: () => void;
  onPasteText?: () => void;
  headingRef?: React.RefObject<HTMLHeadingElement | null>;
  hideHeading?: boolean;
}

export function AnalysisResult({
  report, company, role, dirty, saving, saved, historyLoading, error, onSave, onPasteText, headingRef, hideHeading = false,
}: AnalysisResultProps) {
  const scoreId = React.useId();
  const scannedKinds = documentKinds.filter(kind =>
    report.documents[kind]?.document_diagnostics.extractionQuality === 'pdf_without_text');

  return (
    <section className="grid min-w-0 gap-4 border-t border-hairline pt-6" aria-label="Analysis result">
      <div className="grid min-w-0 gap-2 rounded-2xl border border-hairline bg-surface-elevated/70 p-4 sm:p-5">
        {!hideHeading && (
          <h2 ref={headingRef} tabIndex={-1} aria-describedby={scoreId} className="font-display text-lg font-semibold">
            Analysis result
          </h2>
        )}
        <div id={scoreId} className="flex flex-wrap items-center gap-3">
          {report.score.overall !== null && (
            <p className="font-display text-3xl font-semibold tabular-nums text-primary-ink">
              {formatScore(report.score.overall)} <span className="text-sm font-medium text-muted-foreground">of 100</span>
            </p>
          )}
          <Badge variant="secondary">{formatBandLabel(report.score.band, 'Partial analysis · No final score')}</Badge>
        </div>
        {report.status === 'complete' && (
          <p className="text-sm text-muted-foreground">The score compares these documents with the requirements recognized in this job.</p>
        )}
      </div>
      {report.score.combinedFormula && (
        <section className="grid min-w-0 gap-3 rounded-xl border border-hairline p-4">
          <p className="text-sm text-muted-foreground">Combined result with 75% resume and 25% cover letter.</p>
          <DimensionList dimensions={report.score.dimensions} />
        </section>
      )}
      {report.status === 'partial' && (scannedKinds.length > 0 ? (
        <div className="grid gap-2">
          <p>We did not find text in this PDF. The job description was kept. Paste the document text to analyze again.</p>
          <Button className="justify-self-start" type="button" variant="glass" onClick={onPasteText}>Paste text</Button>
        </div>
      ) : (
        <p>We did not find requirements the tool recognizes in the description. The data you provided remains here. See What to review to check structure and clarity. To try to get a score, paste the full job description, including requirements, and analyze again.</p>
      ))}
      {report.crossChecks?.some(item => item.remediation) && (
        <div className="grid grid-cols-1 gap-1">
          <h3 className="font-semibold">Cross-check between resume and cover letter</h3>
          <ul className="list-disc pl-5">{report.crossChecks.filter(item => item.remediation).map(item => (
            <li key={item.id}>
              {item.observed}. {item.remediation}
              <ul className="list-disc pl-5">
                {item.evidence.map(({ source, excerpt }) => <li key={`${source}-${excerpt}`}>{documentLabels[source]} · <q className="[overflow-wrap:anywhere]">{excerpt}</q></li>)}
              </ul>
            </li>))}
          </ul>
        </div>
      )}
      {documentKinds.map(kind => report.documents[kind] && <DocumentResult key={kind} report={report.documents[kind]} showScore={Boolean(report.documents.cv && report.documents.letter)} />)}
      <AnalysisExportActions report={report} company={company} role={role} />
      {error && <Banner variant="danger" role="alert">{error}</Banner>}
      {dirty && <Banner variant="warning" dismissible={false}>The data changed. Analyze again to update the result.</Banner>}
      {onSave && <Button className="justify-self-start" type="button" variant="glass" disabled={saving || saved || dirty || historyLoading} onClick={onSave}>{saving ? 'Saving…' : saved ? 'Analysis saved' : 'Save analysis for this job'}</Button>}
    </section>
  );
}
