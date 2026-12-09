import {
  Button,
  Modal,
  ModalBody,
  ModalContent,
  ModalDescription,
  ModalFooter,
  ModalHeader,
  ModalTitle,
  ModalTrigger,
  Switch,
} from '@personal-platform/ui';
import * as React from 'react';
import {
  canApplyFitResponse,
  DEFAULT_FIT_SELECTION,
  evaluateJobFit,
  explainLocalPriority,
  fitFixtures,
  type FitFixture,
  type FitSelection,
  type FitSessionContext,
  type FitSimulationOutcome,
} from '../domain/job-fit-prototype.ts';
import {
  JobFitResultView,
  JobFitReviewView,
  LocalFallbackSection,
} from './job-fit-prototype-views.tsx';

type PanelStage = 'review' | 'waiting' | 'result' | 'local';

function FixturePanel({
  fixture,
  assistanceEnabled,
}: {
  fixture: FitFixture;
  assistanceEnabled: boolean;
}) {
  const [open, setOpen] = React.useState(false);
  const [stage, setStage] = React.useState<PanelStage>('review');
  const [selection, setSelection] = React.useState<FitSelection>(DEFAULT_FIT_SELECTION);
  const [revision, setRevision] = React.useState(0);
  const [confirmed, setConfirmed] = React.useState(false);
  const [outcome, setOutcome] = React.useState<FitSimulationOutcome | null>(null);
  const [statusNotice, setStatusNotice] = React.useState<string | null>(null);

  const pending = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const heading = React.useRef<HTMLHeadingElement>(null);
  const contextRef = React.useRef<FitSessionContext>({
    open: false,
    fixtureId: fixture.id,
    selection: DEFAULT_FIT_SELECTION,
    revision: 0,
    assistanceEnabled,
  });

  contextRef.current = {
    open,
    fixtureId: fixture.id,
    selection,
    revision,
    assistanceEnabled,
  };

  const unavailable =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('simular-falha-aderencia') === '1';
  const requirementId = `${fixture.id}-JD`;
  const evidenceId = `${fixture.id}-CV`;
  const finished = stage === 'result' || stage === 'local';

  function clearPendingTimer() {
    if (pending.current !== null) {
      clearTimeout(pending.current);
      pending.current = null;
    }
  }

  React.useEffect(() => clearPendingTimer, []);

  React.useEffect(() => {
    if (!assistanceEnabled && stage === 'waiting') {
      clearPendingTimer();
      setRevision((current) => current + 1);
      setConfirmed(false);
      setOutcome(evaluateJobFit(fixture, selection, { unavailable, assistanceEnabled: false }));
      setStage('result');
    }
  }, [assistanceEnabled, stage, fixture, selection, unavailable]);

  React.useLayoutEffect(() => {
    if (open) heading.current?.focus();
  }, [open, stage]);

  function changeOpen(next: boolean) {
    clearPendingTimer();
    const nextRevision = revision + 1;
    contextRef.current = { ...contextRef.current, open: next, revision: nextRevision };
    setRevision(nextRevision);
    setConfirmed(false);
    setOutcome(null);
    setStatusNotice(null);
    setOpen(next);
    if (next) {
      setSelection(DEFAULT_FIT_SELECTION);
      setStage('review');
    }
  }

  function updateSelection(patch: Partial<FitSelection>) {
    clearPendingTimer();
    const nextSelection = { ...selection, ...patch };
    const nextRevision = revision + 1;
    contextRef.current = {
      ...contextRef.current,
      selection: nextSelection,
      revision: nextRevision,
    };
    setSelection(nextSelection);
    setRevision(nextRevision);
    if (confirmed) {
      setStatusNotice('Excerpt changed. Confirm again before generating the suggestion.');
    }
    setConfirmed(false);
    setOutcome(null);
  }

  function cancelWaiting() {
    clearPendingTimer();
    const nextRevision = revision + 1;
    contextRef.current = { ...contextRef.current, revision: nextRevision };
    setRevision(nextRevision);
    setConfirmed(false);
    setOutcome(null);
    setStatusNotice('Request canceled. The excerpt confirmation was invalidated.');
    setStage('review');
  }

  function returnToReview() {
    clearPendingTimer();
    const nextRevision = revision + 1;
    contextRef.current = { ...contextRef.current, revision: nextRevision };
    setRevision(nextRevision);
    setConfirmed(false);
    setOutcome(null);
    setStatusNotice(null);
    setStage('review');
  }

  function simulate() {
    if (!confirmed || !assistanceEnabled) return;
    clearPendingTimer();
    const request = {
      fixtureId: fixture.id,
      selection: { ...selection },
      revision,
    };
    setStatusNotice(null);
    setOutcome(null);
    setStage('waiting');
    pending.current = setTimeout(() => {
      pending.current = null;
      if (!canApplyFitResponse(request, contextRef.current)) return;
      setOutcome(
        evaluateJobFit(fixture, request.selection, {
          unavailable,
          assistanceEnabled: contextRef.current.assistanceEnabled,
        }),
      );
      setStage('result');
    }, 350);
  }

  const headingText =
    stage === 'review'
      ? 'Review minimum excerpt'
      : stage === 'waiting'
        ? 'Preparing suggestion'
        : outcome?.kind === 'supported'
          ? 'Simulated explanation'
          : 'Resultado local';

  return (
    <Modal open={open} onOpenChange={changeOpen}>
      <ModalTrigger asChild>
        <Button type="button" variant="glass" aria-label={`Explain fit · ${fixture.role}`}>
          Explain fit
        </Button>
      </ModalTrigger>
      <ModalContent
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          heading.current?.focus();
        }}
      >
        <ModalHeader>
          <div className="pr-8">
            <ModalTitle>Explain fit</ModalTitle>
            <ModalDescription>{fixture.role} · Local simulation with synthetic data</ModalDescription>
          </div>
        </ModalHeader>
        <ModalBody className="flex flex-col gap-4">
          <h3 ref={heading} tabIndex={-1} className="font-semibold outline-none">
            {headingText}
          </h3>

          {statusNotice && (
            <p role="status" className="text-sm text-muted-foreground">
              {statusNotice}
            </p>
          )}

          {stage === 'review' && (
            <JobFitReviewView
              fixture={fixture}
              requirementId={requirementId}
              evidenceId={evidenceId}
              selection={selection}
              confirmed={confirmed}
              assistanceEnabled={assistanceEnabled}
              onUpdateSelection={updateSelection}
              onConfirmChange={setConfirmed}
            />
          )}

          {stage === 'waiting' && (
            <p role="status" className="text-sm">
              Simulating the fit explanation… You can cancel at any time.
            </p>
          )}

          {stage === 'result' && outcome && (
            <JobFitResultView
              fixture={fixture}
              outcome={outcome}
              requirementId={requirementId}
              evidenceId={evidenceId}
            />
          )}

          {stage === 'local' && (
            <LocalFallbackSection
              fixture={fixture}
              prioritySummary={explainLocalPriority(fixture)}
              requirementId={requirementId}
            />
          )}
        </ModalBody>
        <ModalFooter className="flex flex-wrap gap-2">
          {stage === 'review' && (
            <>
              <Button type="button" variant="glass-accent" disabled={!confirmed || !assistanceEnabled} onClick={simulate}>
                Generate suggestion
              </Button>
              <Button type="button" variant="glass" onClick={() => setStage('local')}>
                View local result
              </Button>
              <Button type="button" variant="ghost" onClick={() => changeOpen(false)}>
                Cancel
              </Button>
            </>
          )}
          {stage === 'waiting' && (
            <Button type="button" variant="glass" onClick={cancelWaiting}>
              Cancel
            </Button>
          )}
          {finished && (
            <>
              <Button type="button" variant="glass" onClick={returnToReview}>
                Review excerpts
              </Button>
              <Button type="button" variant="ghost" onClick={() => changeOpen(false)}>
                Close
              </Button>
            </>
          )}
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}

export default function JobFitPrototype() {
  const [assistanceEnabled, setAssistanceEnabled] = React.useState(true);
  const toggleId = React.useId();

  return (
    <section aria-labelledby="ci-fit-prototype" className="rounded-lg border border-hairline p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="ci-fit-prototype" className="font-semibold">Local fit prototype</h2>
        <div className="inline-flex items-center gap-2 text-sm">
          <Switch
            id={toggleId}
            checked={assistanceEnabled}
            onCheckedChange={setAssistanceEnabled}
          />
          <label htmlFor={toggleId} className="cursor-pointer select-none">
            Simulated assistance active
          </label>
        </div>
      </div>
      <ul className="mt-2 flex flex-col gap-2">
        {fitFixtures.map((fixture) => (
          <li key={fixture.id} className="flex flex-wrap items-center justify-between gap-2">
            <span>{fixture.role} · Synthetic job</span>
            <FixturePanel fixture={fixture} assistanceEnabled={assistanceEnabled} />
          </li>
        ))}
      </ul>
    </section>
  );
}
