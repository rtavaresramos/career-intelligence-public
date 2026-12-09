import { Badge, Card, CardContent, CardHeader, CardTitle } from '@personal-platform/ui';
import { AlertTriangle, CheckCircle2, MessageSquareMore, ShieldAlert } from 'lucide-react';
import * as React from 'react';
import {
  evaluateApplicationQuality,
  type RepeatCompanyMatch,
} from '../domain/application-quality-checks.ts';
import type { JobApplication } from '../domain/types.ts';

export interface ApplicationQualityCardProps {
  job: JobApplication;
  cvText: string;
  letterText?: string | null;
  repeatMatches?: RepeatCompanyMatch[];
}

export function ApplicationQualityCard({
  job,
  cvText,
  letterText,
  repeatMatches = [],
}: ApplicationQualityCardProps) {
  const report = React.useMemo(
    () => evaluateApplicationQuality(job, cvText, letterText),
    [job, cvText, letterText],
  );

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-2">
        <CardTitle className="flex items-center gap-2 text-base">
          <ShieldAlert className="size-4 text-primary" aria-hidden="true" />
          Germany Application Quality Checks
        </CardTitle>
        <Badge variant={report.roleArchetype.isAiFirst ? 'accent' : 'outline'} className="text-[11px]">
          {report.roleArchetype.label}
        </Badge>
      </CardHeader>
      <CardContent className="flex flex-col gap-3 text-xs">
        {repeatMatches.length > 0 && (
          <div
            role="status"
            className="flex items-start gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 p-2.5 text-amber-200"
          >
            <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <div>
              <strong className="font-semibold">Repeat company detected:</strong> You already have{' '}
              {repeatMatches.length} other application(s) at {job.company} (
              {repeatMatches.map((m) => `${m.role} · ${m.status}`).join('; ')}). Add context or reach out directly instead of submitting cold.
            </div>
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          <Badge variant={report.aiCliches.length === 0 ? 'secondary' : 'destructive'}>
            {report.aiCliches.length === 0
              ? '0 AI clichés'
              : `${report.aiCliches.length} AI cliché(s): ${report.aiCliches.join(', ')}`}
          </Badge>

          {report.templateLeaks.length > 0 && (
            <Badge variant="destructive">
              Template leak: {report.templateLeaks.join(', ')}
            </Badge>
          )}

          {report.internalJargon.length > 0 && (
            <Badge variant="destructive">
              Internal jargon: {report.internalJargon.join(', ')}
            </Badge>
          )}

          {report.keywordCoverage.keywords.length > 0 && (
            <Badge
              variant={
                report.keywordCoverage.covered.length >= Math.min(5, report.keywordCoverage.keywords.length)
                  ? 'secondary'
                  : 'outline'
              }
            >
              JD keywords: {report.keywordCoverage.covered.length}/{report.keywordCoverage.keywords.length} covered
            </Badge>
          )}

          <Badge variant={report.withinTwoPages ? 'secondary' : 'destructive'}>
            {report.withinTwoPages
              ? `~${report.estimatedPages}p (7s scan OK)`
              : `~${report.estimatedPages}p (trim to ≤ 2 pages)`}
          </Badge>

          {report.germanAnschreibenRecommended && (
            <Badge variant="outline">
              Germany role: consider attaching a tailored Anschreiben / Cover Letter
            </Badge>
          )}

          {report.roleArchetype.isAiFirst && (
            <Badge variant={report.aiEvalSignalPresent ? 'accent' : 'outline'}>
              {report.aiEvalSignalPresent
                ? 'AI Evals / Production signal ✓'
                : 'Add AI Evals / latency / observability signal'}
            </Badge>
          )}
        </div>

        {report.aiEvalSignalMissing && (
          <div className="flex items-start gap-2 rounded-md border border-primary/30 bg-primary/5 p-2.5 text-foreground">
            <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-primary" aria-hidden="true" />
            <span>
              <strong className="font-semibold">AI-First Hiring Bar (69% of roles):</strong>{' '}
              {report.roleArchetype.hint} Consider surfacing a real eval, benchmark, tracing, or latency/cost metric in your CV or cover letter.
            </span>
          </div>
        )}

        {report.keywordCoverage.missing.length > 0 && (
          <p className="text-muted-foreground">
            <strong className="text-foreground">Missing JD keywords in active CV:</strong>{' '}
            {report.keywordCoverage.missing.join(' · ')}
          </p>
        )}

        {(report.knockoutHints.length > 0 || report.roleTrackDrift.length > 0) && (
          <ul className="space-y-1 rounded-md border border-amber-500/30 bg-amber-500/5 p-2.5 text-amber-200">
            {[...report.roleTrackDrift, ...report.knockoutHints].map((hint, index) => (
              <li key={index} className="flex items-start gap-1.5">
                <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                <span>{hint}</span>
              </li>
            ))}
          </ul>
        )}

        {job.status === 'Aplicado' && (
          <div className="flex items-start gap-2 rounded-md border border-primary/30 bg-primary/5 p-2.5 text-foreground">
            {report.followUpDue ? (
              <MessageSquareMore className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
            )}
            <div>
              <strong>Post-apply follow-up:</strong> Don&apos;t wait in silence — check 1st-degree LinkedIn connections at{' '}
              {job.company} and send a brief, human note to the hiring manager or recruiter 3–5 days after applying
              {report.daysSinceApplied !== null ? ` (${report.daysSinceApplied}d since applied)` : ''}.
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
