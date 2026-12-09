import { Checkbox } from '@personal-platform/ui';
import * as React from 'react';
import {
  type InterviewPrepFixture,
  type InterviewPrepOutcome,
  type InterviewPrepSelection,
  type LocalInterviewFallback,
} from '../domain/interview-prep-prototype.ts';

export function LocalInterviewFallbackSection({
  fixture,
  fallback,
  requirementId,
}: {
  fixture: InterviewPrepFixture;
  fallback: LocalInterviewFallback;
  requirementId: string;
}) {
  return (
    <div className="flex flex-col gap-3 text-sm">
      <section>
        <h4 className="font-semibold">Local checklist of available requirements</h4>
        <ul className="list-disc space-y-2 pl-5">
          {fallback.checklist.map((item) => (
            <li key={item.id}>
              {item.label} · {requirementId} <q lang={fixture.lang}>{item.excerpt}</q>
            </li>
          ))}
        </ul>
      </section>
      <section>
        <h4 className="font-semibold">General preparation questions</h4>
        <p className="mb-2 text-muted-foreground">
          General questions, without personalization by the job or claims about your profile.
        </p>
        <ul className="list-disc space-y-2 pl-5">
          {fallback.generalQuestions.map((item) => (
            <li key={item.id}>
              <strong>{item.label}: </strong>
              {item.question}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

export function InterviewPrepReviewView({
  fixture,
  requirementId,
  cvId,
  evidenceId,
  selection,
  confirmed,
  assistanceEnabled,
  onUpdateSelection,
  onConfirmChange,
}: {
  fixture: InterviewPrepFixture;
  requirementId: string;
  cvId: string;
  evidenceId: string;
  selection: InterviewPrepSelection;
  confirmed: boolean;
  assistanceEnabled: boolean;
  onUpdateSelection: (patch: Partial<InterviewPrepSelection>) => void;
  onConfirmChange: (confirmed: boolean) => void;
}) {
  const idPrefix = React.useId();

  return (
    <div className="flex flex-col gap-3 text-sm">
      <p className="text-muted-foreground">
        Generates practice questions from selected excerpts and separates what still needs confirmation. Practice does not change the stage or application history.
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
            <span lang={fixture.lang}>{fixture.description}</span>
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
            <strong className="block">Synthetic resume · {cvId}</strong>
            <span lang={fixture.lang}>{fixture.cv}</span>
          </label>
        </div>
        {fixture.evidence && (
          <div className="flex items-start gap-2 rounded-lg border border-hairline p-3">
            <Checkbox
              id={`${idPrefix}-evidence`}
              className="mt-1"
              checked={selection.evidence}
              onCheckedChange={(checked) => onUpdateSelection({ evidence: checked === true })}
            />
            <label htmlFor={`${idPrefix}-evidence`} className="min-w-0 cursor-pointer">
              <strong className="block">Verified evidence · {evidenceId}</strong>
              <span lang={fixture.lang}>{fixture.evidence}</span>
            </label>
          </div>
        )}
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
            I confirm the minimum excerpt for this review to generate the local practice script.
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

export function InterviewPrepResultView({
  fixture,
  outcome,
  requirementId,
}: {
  fixture: InterviewPrepFixture;
  outcome: InterviewPrepOutcome;
  requirementId: string;
}) {
  if (outcome.kind !== 'supported') {
    return (
      <div className="flex flex-col gap-4 text-sm">
        <p role={outcome.kind === 'failed' ? 'alert' : 'status'}>{outcome.reason}</p>
        <LocalInterviewFallbackSection
          fixture={fixture}
          fallback={outcome.localFallback}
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
        Simulated script ready for practice. Practice does not change the application stage.
      </p>

      <section>
        <h4 className="font-semibold">O que a vaga pede</h4>
        <ul className="list-disc space-y-2 pl-5">
          {outcome.items.map((item) => (
            <li key={item.id}>
              {item.label} · {requirementId} <q lang={fixture.lang}>{item.excerpt}</q>
            </li>
          ))}
        </ul>
      </section>

      {supportedItems.length > 0 && (
        <section>
          <h4 className="font-semibold">O que seu perfil comprova</h4>
          <ul className="list-disc space-y-2 pl-5">
            {supportedItems.map((item) => (
              <li key={item.id}>
                {item.label} · {item.anchorId} <q lang={fixture.lang}>{item.support}</q>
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
              <li key={item.id}>
                <strong>Lacuna identificada · </strong>
                {item.label} · {requirementId} <q lang={fixture.lang}>{item.excerpt}</q>. {item.gapExplanation}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section>
        <h4 className="font-semibold">Practice questions</h4>
        <ul className="space-y-3">
          {outcome.questions.map((item) => (
            <li key={item.id} className="rounded-lg border border-hairline p-3">
              <p className="font-medium">{item.question}</p>
              <p className="mt-1 text-muted-foreground">
                <strong>Habilidade a demonstrar: </strong>
                {item.skillToDemonstrate}
              </p>
              {item.anchorId && item.anchorQuote ? (
                <p className="mt-1 text-muted-foreground">
                  <strong>Authorized anchor ({item.anchorId}): </strong>
                  <q lang={fixture.lang}>{item.anchorQuote}</q>
                </p>
              ) : (
                <p className="mt-1 text-muted-foreground">
                  <strong>Lacuna a explorar: </strong>
                  No evidence in the excerpt for {item.requirementLabel}.
                </p>
              )}
              <p className="mt-1 text-muted-foreground">
                <strong>O que preparar: </strong>
                {item.preparationPrompt}
              </p>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
