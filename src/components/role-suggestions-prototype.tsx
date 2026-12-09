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
  applyTargetRoleChoice,
  canApplyRoleSuggestionResponse,
  DEFAULT_ROLE_SUGGESTION_SELECTION,
  evaluateRoleSuggestions,
  getLocalTaxonomyRoles,
  roleSuggestionFixtures,
  type RoleSuggestionFixture,
  type RoleSuggestionOutcome,
  type RoleSuggestionSelection,
  type RoleSuggestionSessionContext,
} from '../domain/role-suggestions-prototype.ts';
import {
  LocalTaxonomyFallbackSection,
  RoleSuggestionFooterActions,
  RoleSuggestionResultView,
  RoleSuggestionReviewView,
} from './role-suggestions-prototype-views.tsx';

type PanelStage = 'review' | 'waiting' | 'result' | 'local';

function getHeadingText(stage: PanelStage, outcome: RoleSuggestionOutcome | null): string {
  if (stage === 'review') return 'Review minimum excerpt';
  if (stage === 'waiting') return 'Preparing suggestion';
  if (outcome?.kind === 'supported') return 'Simulated role suggestion';
  if (outcome?.kind === 'abstention') return 'Abstention · insufficient data';
  return 'Local result';
}

function RoleFixturePanel({
  fixture,
  currentTargetRole,
  assistanceEnabled,
  onApplyTargetRole,
}: {
  fixture: RoleSuggestionFixture;
  currentTargetRole: string;
  assistanceEnabled: boolean;
  onApplyTargetRole: (nextRole: string) => void;
}) {
  const [open, setOpen] = React.useState(false);
  const [stage, setStage] = React.useState<PanelStage>('review');
  const [selection, setSelection] = React.useState<RoleSuggestionSelection>(
    DEFAULT_ROLE_SUGGESTION_SELECTION,
  );
  const [revision, setRevision] = React.useState(0);
  const [confirmed, setConfirmed] = React.useState(false);
  const [outcome, setOutcome] = React.useState<RoleSuggestionOutcome | null>(null);
  const [statusNotice, setStatusNotice] = React.useState<string | null>(null);

  const pending = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const heading = React.useRef<HTMLHeadingElement>(null);
  const contextRef = React.useRef<RoleSuggestionSessionContext>({
    open: false,
    fixtureId: fixture.id,
    selection: DEFAULT_ROLE_SUGGESTION_SELECTION,
    revision: 0,
    assistanceEnabled,
  });

  contextRef.current = { open, fixtureId: fixture.id, selection, revision, assistanceEnabled };

  const unavailable =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('simular-falha-cargos') === '1';

  function clearPendingTimer() {
    if (pending.current !== null) {
      clearTimeout(pending.current);
      pending.current = null;
    }
  }

  function advanceRevision(patch: Partial<RoleSuggestionSessionContext> = {}) {
    clearPendingTimer();
    const nextRevision = revision + 1;
    contextRef.current = { ...contextRef.current, ...patch, revision: nextRevision };
    setRevision(nextRevision);
    setConfirmed(false);
    setOutcome(null);
  }

  React.useEffect(() => clearPendingTimer, []);

  React.useEffect(() => {
    if (!assistanceEnabled && stage === 'waiting') {
      clearPendingTimer();
      setRevision((current) => current + 1);
      setConfirmed(false);
      setOutcome(evaluateRoleSuggestions(fixture, selection, { unavailable, assistanceEnabled: false }));
      setStage('result');
    }
  }, [assistanceEnabled, stage, fixture, selection, unavailable]);

  React.useLayoutEffect(() => {
    if (open) heading.current?.focus();
  }, [open, stage]);

  function changeOpen(next: boolean) {
    advanceRevision({ open: next });
    setStatusNotice(null);
    setOpen(next);
    if (next) {
      setSelection(DEFAULT_ROLE_SUGGESTION_SELECTION);
      setStage('review');
    }
  }

  function updateSelection(patch: Partial<RoleSuggestionSelection>) {
    const nextSelection = { ...selection, ...patch };
    const wasConfirmed = confirmed;
    advanceRevision({ selection: nextSelection });
    setSelection(nextSelection);
    if (wasConfirmed) {
      setStatusNotice('Excerpt changed. Confirm again before generating the suggestion.');
    }
  }

  function resetToReview(notice: string | null) {
    advanceRevision();
    setStatusNotice(notice);
    setStage('review');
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
      if (!canApplyRoleSuggestionResponse(request, contextRef.current)) return;
      setOutcome(
        evaluateRoleSuggestions(fixture, request.selection, {
          unavailable,
          assistanceEnabled: contextRef.current.assistanceEnabled,
        }),
      );
      setStage('result');
    }, 350);
  }

  function handleSelectRole(chosenRole: string) {
    const nextRole = applyTargetRoleChoice(currentTargetRole, chosenRole, true);
    onApplyTargetRole(nextRole);
    setStatusNotice(`Target role updated after confirmation: ${nextRole}.`);
  }

  return (
    <Modal open={open} onOpenChange={changeOpen}>
      <ModalTrigger asChild>
        <Button type="button" variant="glass" aria-label={`Suggest roles · ${fixture.label}`}>
          Suggest roles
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
            <ModalTitle>Suggest roles</ModalTitle>
            <ModalDescription>{fixture.label} · Local simulation with synthetic data</ModalDescription>
          </div>
        </ModalHeader>
        <ModalBody className="flex flex-col gap-4">
          <h3 ref={heading} tabIndex={-1} className="font-semibold outline-none">
            {getHeadingText(stage, outcome)}
          </h3>

          {statusNotice && (
            <p role="status" className="text-sm text-muted-foreground">
              {statusNotice}
            </p>
          )}

          {stage === 'review' && (
            <RoleSuggestionReviewView
              fixture={fixture}
              currentTargetRole={currentTargetRole}
              selection={selection}
              confirmed={confirmed}
              assistanceEnabled={assistanceEnabled}
              onUpdateSelection={updateSelection}
              onConfirmChange={setConfirmed}
            />
          )}

          {stage === 'waiting' && (
            <p role="status" className="text-sm">
              Simulating role suggestions… You can cancel at any time.
            </p>
          )}

          {stage === 'result' && outcome && (
            <RoleSuggestionResultView
              outcome={outcome}
              currentTargetRole={currentTargetRole}
              onSelectRole={handleSelectRole}
              onKeepCurrent={() => setStatusNotice(`Current target role kept: ${currentTargetRole}.`)}
            />
          )}

          {stage === 'local' && (
            <LocalTaxonomyFallbackSection
              currentTargetRole={currentTargetRole}
              localRoles={getLocalTaxonomyRoles(fixture)}
              onSelectRole={handleSelectRole}
              onKeepCurrent={() => setStatusNotice(`Current target role kept: ${currentTargetRole}.`)}
            />
          )}
        </ModalBody>
        <ModalFooter className="flex flex-wrap gap-2">
          <RoleSuggestionFooterActions
            stage={stage}
            confirmed={confirmed}
            assistanceEnabled={assistanceEnabled}
            onSimulate={simulate}
            onShowLocal={() => setStage('local')}
            onCancelWaiting={() =>
              resetToReview('Request canceled. The excerpt confirmation was invalidated.')
            }
            onReturnToReview={() => resetToReview(null)}
            onClose={() => changeOpen(false)}
          />
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}

export default function RoleSuggestionsPrototype() {
  const [assistanceEnabled, setAssistanceEnabled] = React.useState(true);
  const toggleId = React.useId();
  const [targetRoles, setTargetRoles] = React.useState<Record<RoleSuggestionFixture['id'], string>>({
    EN03: roleSuggestionFixtures[0].initialTargetRole,
    EN09: roleSuggestionFixtures[1].initialTargetRole,
  });

  return (
    <section aria-labelledby="ci-role-suggestions-prototype" className="rounded-lg border border-hairline p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="ci-role-suggestions-prototype" className="font-semibold">Local role suggestions prototype</h2>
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
        {roleSuggestionFixtures.map((fixture) => (
          <li key={fixture.id} className="flex flex-wrap items-center justify-between gap-2">
            <span>
              {fixture.label} · Current target role: <strong>{targetRoles[fixture.id]}</strong>
            </span>
            <RoleFixturePanel
              fixture={fixture}
              currentTargetRole={targetRoles[fixture.id]}
              assistanceEnabled={assistanceEnabled}
              onApplyTargetRole={(nextRole) =>
                setTargetRoles((current) => ({ ...current, [fixture.id]: nextRole }))
              }
            />
          </li>
        ))}
      </ul>
    </section>
  );
}
