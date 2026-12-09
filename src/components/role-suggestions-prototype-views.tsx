import { Button, Checkbox } from '@personal-platform/ui';
import * as React from 'react';
import {
  type RoleSuggestionFixture,
  type RoleSuggestionOutcome,
  type RoleSuggestionSelection,
} from '../domain/role-suggestions-prototype.ts';

export function LocalTaxonomyFallbackSection({
  currentTargetRole,
  localRoles,
  onSelectRole,
  onKeepCurrent,
}: {
  currentTargetRole: string;
  localRoles: readonly string[];
  onSelectRole: (role: string) => void;
  onKeepCurrent: () => void;
}) {
  return (
    <div className="flex flex-col gap-3 text-sm">
      <section>
        <h4 className="font-semibold">Current target role preserved</h4>
        <p>{currentTargetRole}</p>
      </section>
      <section className="flex flex-col gap-2">
        <h4 className="font-semibold">Deterministic suggestions from local taxonomy</h4>
        <ul className="flex flex-col gap-2">
          {localRoles.map((role) => {
            const isCurrent = role === currentTargetRole;
            return (
              <li
                key={role}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-hairline p-2"
              >
                <span>{role}</span>
                <Button
                  type="button"
                  variant="glass"
                  disabled={isCurrent}
                  onClick={() => onSelectRole(role)}
                >
                  {isCurrent ? 'Current target role' : 'Use as target role'}
                </Button>
              </li>
            );
          })}
        </ul>
      </section>
      <div>
        <Button type="button" variant="ghost" onClick={onKeepCurrent}>
          Keep current target role
        </Button>
      </div>
    </div>
  );
}

export function RoleSuggestionReviewView({
  fixture,
  currentTargetRole,
  selection,
  confirmed,
  assistanceEnabled,
  onUpdateSelection,
  onConfirmChange,
}: {
  fixture: RoleSuggestionFixture;
  currentTargetRole: string;
  selection: RoleSuggestionSelection;
  confirmed: boolean;
  assistanceEnabled: boolean;
  onUpdateSelection: (patch: Partial<RoleSuggestionSelection>) => void;
  onConfirmChange: (confirmed: boolean) => void;
}) {
  const idPrefix = React.useId();

  return (
    <div className="flex flex-col gap-3 text-sm">
      <p className="text-muted-foreground">
        Suggests roles based only on the excerpts selected below. Your current target role ({currentTargetRole}) does not change without your explicit confirmation.
      </p>
      <fieldset className="flex flex-col gap-3">
        <legend className="mb-2 font-medium">Minimum excerpt for this review</legend>
        <div className="flex items-start gap-2 rounded-lg border border-hairline p-3">
          <Checkbox
            id={`${idPrefix}-context`}
            className="mt-1"
            checked={selection.context}
            onCheckedChange={(checked) => onUpdateSelection({ context: checked === true })}
          />
          <label htmlFor={`${idPrefix}-context`} className="min-w-0 cursor-pointer">
            <strong className="block">Job context · {fixture.contextId}</strong>
            <span lang="en">{fixture.context}</span>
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
            <strong className="block">Synthetic resume · {fixture.cvId}</strong>
            <span lang="en">{fixture.cv}</span>
          </label>
        </div>
        {fixture.evidence && fixture.evidenceId && (
          <div className="flex items-start gap-2 rounded-lg border border-hairline p-3">
            <Checkbox
              id={`${idPrefix}-evidence`}
              className="mt-1"
              checked={selection.evidence}
              onCheckedChange={(checked) => onUpdateSelection({ evidence: checked === true })}
            />
            <label htmlFor={`${idPrefix}-evidence`} className="min-w-0 cursor-pointer">
              <strong className="block">Verified evidence · {fixture.evidenceId}</strong>
              <span lang="en">{fixture.evidence}</span>
            </label>
          </div>
        )}
        <p className="text-muted-foreground">
          This excerpt excludes contacts, metadata, and documents from your account.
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

export function RoleSuggestionResultView({
  outcome,
  currentTargetRole,
  onSelectRole,
  onKeepCurrent,
}: {
  outcome: RoleSuggestionOutcome;
  currentTargetRole: string;
  onSelectRole: (role: string) => void;
  onKeepCurrent: () => void;
}) {
  if (outcome.kind !== 'supported') {
    return (
      <div className="flex flex-col gap-4 text-sm">
        <p role={outcome.kind === 'failed' ? 'alert' : 'status'}>{outcome.reason}</p>
        <p className="text-muted-foreground">{outcome.nextStep}</p>
        <LocalTaxonomyFallbackSection
          currentTargetRole={currentTargetRole}
          localRoles={outcome.localRoles}
          onSelectRole={onSelectRole}
          onKeepCurrent={onKeepCurrent}
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4 text-sm">
      <p role="status" className="text-muted-foreground">
        Simulated suggestion completed. Your current target role ({currentTargetRole}) remains unchanged until you confirm below.
      </p>
      <ul className="flex flex-col gap-3">
        {outcome.suggestions.map((item) => {
          const isCurrent = currentTargetRole === item.title;
          return (
            <li key={item.title} className="flex flex-col gap-2 rounded-lg border border-hairline p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <strong className="text-base">{item.title}</strong>
                <Button
                  type="button"
                  disabled={isCurrent}
                  onClick={() => onSelectRole(item.title)}
                >
                  {isCurrent ? 'Current target role' : 'Use as target role'}
                </Button>
              </div>
              <p>{item.rationale}</p>
              <section>
                <h4 className="font-semibold">Literal sources used</h4>
                <ul className="list-disc space-y-1 pl-5">
                  {item.sources.map((source) => (
                    <li key={source.id}>
                      {source.label} · {source.id} <q lang="en">{source.excerpt}</q>
                    </li>
                  ))}
                </ul>
              </section>
            </li>
          );
        })}
      </ul>
      <LocalTaxonomyFallbackSection
        currentTargetRole={currentTargetRole}
        localRoles={outcome.localRoles}
        onSelectRole={onSelectRole}
        onKeepCurrent={onKeepCurrent}
      />
    </div>
  );
}

export function RoleSuggestionFooterActions({
  stage,
  confirmed,
  assistanceEnabled,
  onSimulate,
  onShowLocal,
  onCancelWaiting,
  onReturnToReview,
  onClose,
}: {
  stage: 'review' | 'waiting' | 'result' | 'local';
  confirmed: boolean;
  assistanceEnabled: boolean;
  onSimulate: () => void;
  onShowLocal: () => void;
  onCancelWaiting: () => void;
  onReturnToReview: () => void;
  onClose: () => void;
}) {
  if (stage === 'review') {
    return (
      <>
        <Button type="button" variant="glass-accent" disabled={!confirmed || !assistanceEnabled} onClick={onSimulate}>
          Generate suggestion
        </Button>
        <Button type="button" variant="glass" onClick={onShowLocal}>
          View local result
        </Button>
        <Button type="button" variant="ghost" onClick={onClose}>
          Cancel
        </Button>
      </>
    );
  }
  if (stage === 'waiting') {
    return (
      <Button type="button" variant="glass" onClick={onCancelWaiting}>
        Cancel
      </Button>
    );
  }
  return (
    <>
      <Button type="button" variant="glass" onClick={onReturnToReview}>
        Review excerpts
      </Button>
      <Button type="button" variant="ghost" onClick={onClose}>
        Close
      </Button>
    </>
  );
}
