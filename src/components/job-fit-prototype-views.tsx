import { Checkbox } from '@personal-platform/ui';
import * as React from 'react';
import {
  type FitFixture,
  type FitSelection,
  type FitSimulationOutcome,
} from '../domain/job-fit-prototype.ts';

export function LocalFallbackSection({
  fixture,
  prioritySummary,
  requirementId,
}: {
  fixture: FitFixture;
  prioritySummary: string;
  requirementId: string;
}) {
  return (
    <div className="flex flex-col gap-3 text-sm">
      <section>
        <h4 className="font-semibold">Local priority criterion</h4>
        <p>{prioritySummary}</p>
      </section>
      <section>
        <h4 className="font-semibold">Locally available requirements</h4>
        <ul className="list-disc space-y-2 pl-5">
          {fixture.requirements.map((item) => (
            <li key={item.label}>
              {item.label} · {requirementId} <q lang="en">{item.excerpt}</q>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

export function JobFitReviewView({
  fixture,
  requirementId,
  evidenceId,
  selection,
  confirmed,
  assistanceEnabled,
  onUpdateSelection,
  onConfirmChange,
}: {
  fixture: FitFixture;
  requirementId: string;
  evidenceId: string;
  selection: FitSelection;
  confirmed: boolean;
  assistanceEnabled: boolean;
  onUpdateSelection: (patch: Partial<FitSelection>) => void;
  onConfirmChange: (confirmed: boolean) => void;
}) {
  const idPrefix = React.useId();

  return (
    <div className="flex flex-col gap-3 text-sm">
      <p className="text-muted-foreground">
        Relates job requirements to selected resume excerpts or indicates what still needs confirmation. Queue order and stage do not change.
      </p>
      <fieldset className="flex flex-col gap-3">
        <legend className="mb-2 font-medium">Excerpts included in this review</legend>
        <div className="flex items-start gap-2 rounded-lg border border-hairline p-3">
          <Checkbox
            id={`${idPrefix}-description`}
            className="mt-1"
            checked={selection.description}
            onCheckedChange={(checked) => onUpdateSelection({ description: checked === true })}
          />
          <label htmlFor={`${idPrefix}-description`} className="min-w-0 cursor-pointer">
            <strong className="block">Job description · {requirementId}</strong>
            <span lang="en">{fixture.description}</span>
          </label>
        </div>
        <div className="flex items-start gap-2 rounded-lg border border-hairline p-3">
          <Checkbox
            id={`${idPrefix}-cv`}
            className="mt-1"
            checked={selection.cv}
            onCheckedChange={(checked) => onUpdateSelection({ cv: checked === true })}
          />
          <label htmlFor={`${idPrefix}-cv`} className="min-w-0 cursor-pointer">
            <strong className="block">Synthetic resume · {evidenceId}</strong>
            <span lang="en">{fixture.cv}</span>
          </label>
        </div>
        <p className="text-muted-foreground">
          O recorte exclui contatos, metadados e documentos da sua conta.
        </p>
      </fieldset>

      {assistanceEnabled ? (
        <div className="flex items-start gap-2 rounded-lg border border-hairline bg-background/60 p-3">
          <Checkbox
            id={`${idPrefix}-confirm`}
            className="mt-1"
            checked={confirmed}
            onCheckedChange={(checked) => onConfirmChange(checked === true)}
          />
          <label htmlFor={`${idPrefix}-confirm`} className="cursor-pointer">
            I confirm the minimum excerpt for this review to generate the local suggestion.
          </label>
        </div>
      ) : (
        <p role="status" className="text-muted-foreground">
          Simulated assistance is off. You can view the local result below.
        </p>
      )}
    </div>
  );
}

export function JobFitResultView({
  fixture,
  outcome,
  requirementId,
  evidenceId,
}: {
  fixture: FitFixture;
  outcome: FitSimulationOutcome;
  requirementId: string;
  evidenceId: string;
}) {
  if (outcome.kind !== 'supported') {
    return (
      <div className="flex flex-col gap-4 text-sm">
        <p role={outcome.kind === 'failed' ? 'alert' : 'status'}>{outcome.reason}</p>
        <LocalFallbackSection
          fixture={fixture}
          prioritySummary={outcome.prioritySummary}
          requirementId={requirementId}
        />
      </div>
    );
  }

  const supportedItems = outcome.items.filter((item) => item.support);
  const gapItems = outcome.items.filter((item) => !item.support);

  return (
    <div className="flex flex-col gap-4 text-sm">
      <p role="status" className="text-muted-foreground">
        Simulated explanation completed as complementary reading.
      </p>
      <section>
        <h4 className="font-semibold">O que a vaga pede</h4>
        <ul className="list-disc space-y-2 pl-5">
          {outcome.items.map((item) => (
            <li key={item.label}>
              {item.label} · {requirementId} <q lang="en">{item.excerpt}</q>
            </li>
          ))}
        </ul>
      </section>
      {supportedItems.length > 0 && (
        <section>
          <h4 className="font-semibold">O que seu perfil comprova</h4>
          <ul className="list-disc space-y-2 pl-5">
            {supportedItems.map((item) => (
              <li key={item.label}>
                {item.label} · {evidenceId} <q lang="en">{item.support}</q>
              </li>
            ))}
          </ul>
        </section>
      )}
      {gapItems.length > 0 && (
        <section>
          <h4 className="font-semibold">O que falta confirmar</h4>
          <ul className="list-disc space-y-2 pl-5">
            {gapItems.map((item) => (
              <li key={item.label}>
                <strong>Lacuna identificada · </strong>
                {item.label} · {requirementId} <q lang="en">{item.excerpt}</q>. {item.clarificationQuestion}
              </li>
            ))}
          </ul>
        </section>
      )}
      <section>
        <h4 className="font-semibold">Local priority criterion</h4>
        <p>{outcome.prioritySummary}</p>
      </section>
    </div>
  );
}
