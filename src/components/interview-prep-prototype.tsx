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
  buildLocalInterviewFallback,
  canApplyInterviewResponse,
  DEFAULT_INTERVIEW_PREP_SELECTION,
  evaluateInterviewPrep,
  interviewPrepFixtures,
  type InterviewPrepFixture,
  type InterviewPrepOutcome,
  type InterviewPrepSelection,
  type InterviewSessionContext,
} from '../domain/interview-prep-prototype.ts';
import {
  InterviewPrepResultView,
  InterviewPrepReviewView,
  LocalInterviewFallbackSection,
} from './interview-prep-prototype-views.tsx';

type PanelStage = 'review' | 'waiting' | 'result' | 'local';

function InterviewFixturePanel({
  fixture,
  assistanceEnabled,
}: {
  fixture: InterviewPrepFixture;
  assistanceEnabled: boolean;
}) {
  const [open, setOpen] = React.useState(false);
  const [stage, setStage] = React.useState<PanelStage>('review');
  const [selection, setSelection] = React.useState<InterviewPrepSelection>(
    DEFAULT_INTERVIEW_PREP_SELECTION,
  );
  const [revision, setRevision] = React.useState(0);
  const [confirmed, setConfirmed] = React.useState(false);
  const [outcome, setOutcome] = React.useState<InterviewPrepOutcome | null>(null);
  const [statusNotice, setStatusNotice] = React.useState<string | null>(null);

  const pending = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const heading = React.useRef<HTMLHeadingElement>(null);
  const contextRef = React.useRef<InterviewSessionContext>({
    open: false,
    fixtureId: fixture.id,
    selection: DEFAULT_INTERVIEW_PREP_SELECTION,
    revision: 0,
    assistanceEnabled,
  });

  contextRef.current = { open, fixtureId: fixture.id, selection, revision, assistanceEnabled };

  const unavailable =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('simular-falha-entrevista') === '1';
  const requirementId = `${fixture.id}-JD`;
  const cvId = `${fixture.id}-CV`;
  const evidenceId = `${fixture.id}-EV`;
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
      setOutcome(evaluateInterviewPrep(fixture, selection, { unavailable, assistanceEnabled: false }));
      setStage('result');
    }
  }, [assistanceEnabled, stage, fixture, selection, unavailable]);

  React.useLayoutEffect(() => {
    if (open) heading.current?.focus();
  }, [open, stage]);

  function resetToReview(notice: string | null) {
    clearPendingTimer();
    const nextRevision = revision + 1;
    contextRef.current = { ...contextRef.current, revision: nextRevision };
    setRevision(nextRevision);
    setConfirmed(false);
    setOutcome(null);
    setStatusNotice(notice);
    setStage('review');
  }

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
      setSelection(DEFAULT_INTERVIEW_PREP_SELECTION);
      setStage('review');
    }
  }

  function updateSelection(patch: Partial<InterviewPrepSelection>) {
    clearPendingTimer();
    const nextSelection = { ...selection, ...patch };
    const nextRevision = revision + 1;
    contextRef.current = { ...contextRef.current, selection: nextSelection, revision: nextRevision };
    setSelection(nextSelection);
    setRevision(nextRevision);
    if (confirmed) {
      setStatusNotice('Selection changed. Confirm again before generating the suggestion.');
    }
    setConfirmed(false);
    setOutcome(null);
  }

  function simulate() {
    if (!confirmed || !assistanceEnabled) return;
    clearPendingTimer();
    const request = { fixtureId: fixture.id, selection: { ...selection }, revision };
    setStatusNotice(null);
    setOutcome(null);
    setStage('waiting');
    pending.current = setTimeout(() => {
      pending.current = null;
      if (!canApplyInterviewResponse(request, contextRef.current)) return;
      setOutcome(
        evaluateInterviewPrep(fixture, request.selection, {
          unavailable,
          assistanceEnabled: contextRef.current.assistanceEnabled,
        }),
      );
      setStage('result');
    }, 350);
  }

  const headingText =
    stage === 'review'
      ? 'Review minimum selection'
      : stage === 'waiting'
        ? 'Preparing suggestion'
        : outcome?.kind === 'supported'
          ? 'Simulated interview script'
          : 'Local result';

  return (
    <Modal open={open} onOpenChange={changeOpen}>
      <ModalTrigger asChild>
        <Button type="button" variant="glass" aria-label={`Prepare interview · ${fixture.role}`}>
          Prepare interview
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
            <ModalTitle>Prepare interview</ModalTitle>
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
            <InterviewPrepReviewView
              fixture={fixture}
              requirementId={requirementId}
              cvId={cvId}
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
              Preparing the simulated interview script… You can cancel at any time.
            </p>
          )}
          {stage === 'result' && outcome && (
            <InterviewPrepResultView
              fixture={fixture}
              outcome={outcome}
              requirementId={requirementId}
            />
          )}
          {stage === 'local' && (
            <LocalInterviewFallbackSection
              fixture={fixture}
              fallback={buildLocalInterviewFallback(fixture)}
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
            <Button
              type="button"
              variant="glass"
              onClick={() =>
                resetToReview('Request canceled. The excerpt confirmation was invalidated.')
              }
            >
              Cancel
            </Button>
          )}
          {finished && (
            <>
              <Button type="button" variant="glass" onClick={() => resetToReview(null)}>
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

export default function InterviewPrepPrototype() {
  const [assistanceEnabled, setAssistanceEnabled] = React.useState(true);
  const toggleId = React.useId();

  return (
    <section aria-labelledby="ci-interview-prototype" className="rounded-lg border border-hairline p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 id="ci-interview-prototype" className="font-semibold">
            Local interview practice prototype
          </h2>
          <p className="text-xs text-muted-foreground">
            Complementary reading with synthetic fixtures; does not change the application stage.
          </p>
        </div>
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
      <ul className="mt-3 flex flex-col gap-2">
        {interviewPrepFixtures.map((fixture) => (
          <li key={fixture.id} className="flex flex-wrap items-center justify-between gap-2">
            <span>{fixture.role} · Synthetic job ({fixture.id})</span>
            <InterviewFixturePanel fixture={fixture} assistanceEnabled={assistanceEnabled} />
          </li>
        ))}
      </ul>
    </section>
  );
}
