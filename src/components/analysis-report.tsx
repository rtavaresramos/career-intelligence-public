import {
  Accordion, AccordionContent, AccordionItem, AccordionTrigger, Badge, Banner,
  Card, CardContent, CardHeader, CardTitle, ProgressBar,
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
  Table, TableBody, TableCaption, TableCell, TableCellNumeric, TableHead, TableHeader, TableRow,
} from '@personal-platform/ui';
import * as React from 'react';
import type { DocumentReport, EvaluationSnapshot } from '../domain/grader/schema.ts';
import { formatDateTime } from '../domain/types.ts';

export const documentKinds = ['cv', 'letter'] as const;
export const documentLabels = { cv: 'Resume', letter: 'Cover letter' };
const sectionLabels = { summary: 'Summary', experience: 'Experience', education: 'Education', skills: 'Skills', projects: 'Projects', evidence: 'Evidence', header: 'Header', body: 'Document text' };
const dimensionLabels: Record<string, string> = {
  jd_relevance: 'Job requirements',
  impact_experience: 'Experience and results',
  structure_ats: 'Structure and readability',
  contact_completeness: 'Contact information',
  hygiene_consistency: 'Clarity and consistency',
};
const checkLabels = { pass: 'Met', review: 'Review', not_applicable: 'Not applicable' };
const bandLabels: Record<string, string> = {
  Pronto: 'Ready',
  Bom: 'Good',
  'Review needed': 'Needs review',
  Desalinhado: 'Misaligned',
};
export function formatBandLabel(band: string | null | undefined, fallback = 'Partial analysis'): string {
  if (!band) return fallback;
  return bandLabels[band] ?? band;
}
export function formatScore(value: number) {
  return value.toLocaleString('en', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
export function DimensionList({ dimensions, className = 'sm:grid-cols-2' }: { dimensions: DocumentReport['score']['dimensions']; className?: string }) {
  return (
    <ul className={`grid gap-4 ${className}`}>
      {dimensions.map(({ id, label, points, maxPoints }) => (
        <li key={id} className="grid min-w-0 gap-2">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-sm">
            <span className="font-medium">{dimensionLabels[id] ?? label}</span>
            <span className="tabular-nums text-muted-foreground">{formatScore(points)} of {maxPoints}</span>
          </div>
          <ProgressBar size="sm" value={maxPoints > 0 ? (points / maxPoints) * 100 : 0}
            aria-label={dimensionLabels[id] ?? label} aria-valuetext={`${formatScore(points)} of ${maxPoints} points`} />
        </li>
      ))}
    </ul>
  );
}

export function DocumentResult({ report, showScore = true }: { report: DocumentReport; showScore?: boolean }) {
  const skills = report.skills_and_requirements;
  const warnings = report.document_diagnostics.warnings;
  const pending = report.checklist.filter(item => item.remediation);
  const requirementsId = React.useId();
  return (
    <Card className="min-w-0">
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
        <CardTitle aria-level={3}>{documentLabels[report.input.documentType]}</CardTitle>
        {showScore && (
          <div className="flex flex-wrap items-center gap-2">
            {report.score.overall !== null && (
              <span className="font-semibold tabular-nums">{formatScore(report.score.overall)} of 100</span>
            )}
            <Badge variant="secondary">{formatBandLabel(report.score.band)}</Badge>
          </div>
        )}
      </CardHeader>
      <CardContent className="grid min-w-0 gap-5 text-sm">
        <section className="grid gap-3">
          <h4 className="font-semibold">Analysis criteria</h4>
          <DimensionList dimensions={report.score.dimensions} />
        </section>
        {warnings.length > 0 && (
          <Banner dismissible={false}>
            <ul className="grid gap-1">{warnings.map(warning => <li key={warning}>{warning}</li>)}</ul>
          </Banner>
        )}
        <section className="grid min-w-0 gap-3">
          <h4 id={requirementsId} className="font-semibold">Job requirements</h4>
          {skills.matched.length || skills.missingFromDocument.length ? (
            <Table density="compact" stickyHeader={false} aria-labelledby={requirementsId}>
              <TableHeader><TableRow>
                <TableHead scope="col">Requirement</TableHead>
                <TableHead scope="col">Priority</TableHead>
                <TableHead scope="col">Where it appears in the document</TableHead>
              </TableRow></TableHeader>
              <TableBody>
                {skills.matched.map(skill => <TableRow key={skill.canonical_term}>
                  <TableHead scope="row" className="whitespace-nowrap text-foreground">{skill.canonical_term}</TableHead>
                  <TableCell className="whitespace-nowrap">{skill.jdPriority === 'must_have' ? 'Required' : 'Nice to have'}</TableCell>
                  <TableCell>
                    <span className="block break-words text-muted-foreground">{sectionLabels[skill.section]} · {skill.matched_variant}</span>
                    <q className="[overflow-wrap:anywhere]">{skill.excerpt}</q>
                  </TableCell>
                </TableRow>)}
                {skills.missingFromDocument.map(skill => <TableRow key={skill.canonical_term}>
                  <TableHead scope="row" className="whitespace-nowrap text-foreground">{skill.canonical_term}</TableHead>
                  <TableCell className="whitespace-nowrap">{skill.jdPriority === 'must_have' ? 'Required' : 'Nice to have'}</TableCell>
                  <TableCell className="text-muted-foreground">Not found</TableCell>
                </TableRow>)}
              </TableBody>
            </Table>
          ) : <p className="text-muted-foreground">We did not find requirements the tool recognizes in the description.</p>}
          {skills.uncatalogedTerms.length > 0 && (
            <p className="text-muted-foreground [overflow-wrap:anywhere]">
              <span className="block font-medium text-foreground">Job terms the tool does not yet recognize</span>
              {skills.uncatalogedTerms.join(', ')}
            </p>
          )}
        </section>
        {pending.length > 0 && (
          <section className="grid gap-2 rounded-xl border border-hairline bg-secondary/30 p-4">
            <h4 className="font-semibold">O que revisar</h4>
            <ul className="grid list-disc gap-2 pl-5 text-muted-foreground">
              {pending.map(item => <li key={item.id}>{item.observed}. {item.remediation}</li>)}
            </ul>
          </section>
        )}
        <Accordion type="multiple" variant="card">
          <AccordionItem value="contact">
            <AccordionTrigger>Recognized contact details</AccordionTrigger>
            <AccordionContent>
              <ul className="list-disc pl-5">
                <li>Name — {report.contact_metadata.hasName ? 'Yes' : 'No'}</li>
                <li>Email — {report.contact_metadata.hasValidEmail ? 'Yes' : 'No'}</li>
                <li>Phone or professional link — {report.contact_metadata.hasPhoneOrProfessionalLink ? 'Yes' : 'No'}</li>
                <li>Location or remote work — {report.contact_metadata.hasLocationOrRemote ? 'Yes' : 'No'}</li>
              </ul>
            </AccordionContent>
          </AccordionItem>
          <AccordionItem value="checklist">
            <AccordionTrigger>View all criteria</AccordionTrigger>
            <AccordionContent>
              <dl className="grid gap-3">
                {report.checklist.map(item => <div key={item.id}>
                  <dt className="font-medium text-foreground">{checkLabels[item.status]} · {item.observed}</dt>
                  <dd>{item.threshold}</dd>
                </div>)}
              </dl>
            </AccordionContent>
          </AccordionItem>
        </Accordion>
      </CardContent>
    </Card>
  );
}

export function SnapshotComparison({ snapshots }: { snapshots: EvaluationSnapshot[] }) {
  const comparisonId = React.useId();
  const [first, setFirst] = React.useState('');
  const [second, setSecond] = React.useState('');
  const a = snapshots.find(snapshot => snapshot.id === (first || snapshots[0]?.id));
  const b = snapshots.find(snapshot => snapshot.id === (second || snapshots[1]?.id));
  const comparable = a && b && a.report.schemaVersion === b.report.schemaVersion && a.report.rubric_version === b.report.rubric_version
    && a.report.taxonomyVersion === b.report.taxonomyVersion && documentKinds.every(kind => Boolean(a.report.documents[kind]) === Boolean(b.report.documents[kind]))
    && a.report.score.overall !== null && b.report.score.overall !== null;
  if (!snapshots.length) return <p>No saved analysis for this job.</p>;
  function label(snapshot: EvaluationSnapshot) {
    const score = snapshot.report.score.overall;
    const documentTypes = documentKinds.filter(kind => snapshot.report.documents[kind]).map(kind => documentLabels[kind].toLowerCase()).join(' e ');
    return `${formatDateTime(snapshot.evaluatedAt)} · ${documentTypes} · ${score === null ? 'Partial analysis' : formatScore(score)}`;
  }
  return (
    <div className="grid grid-cols-1 gap-4">
      <Accordion type="multiple" variant="card">
        {snapshots.map(snapshot => (
          <AccordionItem key={snapshot.id} value={snapshot.id}>
            <AccordionTrigger>{label(snapshot)}</AccordionTrigger>
            <AccordionContent className="grid min-w-0 gap-3">
              <p>Criteria version {snapshot.report.rubric_version}</p>
              {documentKinds.map(kind => snapshot.report.documents[kind] && <DocumentResult key={kind} report={snapshot.report.documents[kind]} />)}
            </AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
      {snapshots.length > 1 && (
        <fieldset className="grid grid-cols-1 gap-2">
          <legend className="font-semibold">Compare saved analyses</legend>
          <div className="grid grid-cols-1 gap-1">
            <label id={`${comparisonId}-first-label`} htmlFor={`${comparisonId}-first`}>First analysis</label>
            <Select value={a?.id} onValueChange={setFirst}>
              <SelectTrigger id={`${comparisonId}-first`} aria-labelledby={`${comparisonId}-first-label`}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {snapshots.map(snapshot => <SelectItem key={snapshot.id} value={snapshot.id}>{label(snapshot)}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-1 gap-1">
            <label id={`${comparisonId}-second-label`} htmlFor={`${comparisonId}-second`}>Second analysis</label>
            <Select value={b?.id} onValueChange={setSecond}>
              <SelectTrigger id={`${comparisonId}-second`} aria-labelledby={`${comparisonId}-second-label`}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {snapshots.map(snapshot => <SelectItem key={snapshot.id} value={snapshot.id}>{label(snapshot)}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          {a?.id === b?.id ? <p>Choose two different analyses.</p> : comparable ? (
            <Table density="compact" stickyHeader={false}>
              <TableCaption className="sr-only">Scores by criterion</TableCaption>
              <TableHeader><TableRow>
                <TableHead scope="col">Criterion</TableHead>
                <TableHead scope="col" numeric>Primeira</TableHead>
                <TableHead scope="col" numeric>Segunda</TableHead>
              </TableRow></TableHeader>
              <TableBody>
                <TableRow>
                  <TableHead scope="row" className="text-foreground">Total</TableHead>
                  <TableCellNumeric>{formatScore(a.report.score.overall!)}</TableCellNumeric>
                  <TableCellNumeric>{formatScore(b.report.score.overall!)}</TableCellNumeric>
                </TableRow>
                {a.report.score.dimensions.map((dimension, index) => <TableRow key={dimension.id}>
                  <TableHead scope="row">{dimension.label}</TableHead>
                  <TableCellNumeric>{formatScore(dimension.points)}</TableCellNumeric>
                  <TableCellNumeric>{formatScore(b.report.score.dimensions[index].points)}</TableCellNumeric>
                </TableRow>)}
              </TableBody>
            </Table>
          ) : <p>{a?.report.score.overall === null || b?.report.score.overall === null
            ? 'Cannot compare analyses without a final score.'
            : !a || !b || !documentKinds.every(kind => Boolean(a.report.documents[kind]) === Boolean(b.report.documents[kind]))
              ? 'Cannot compare analyses with different document types.'
              : 'Cannot compare analyses with different criteria versions.'}</p>}
        </fieldset>
      )}
    </div>
  );
}

