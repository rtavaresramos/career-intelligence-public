import {
  Badge,
  Button,
  EmptyState,
  Modal,
  ModalBody,
  ModalContent,
  ModalDescription,
  ModalFooter,
  ModalHeader,
  ModalTitle,
} from '@personal-platform/ui';
import { RotateCcw, Undo2 } from 'lucide-react';
import * as React from 'react';
import {
  DIMENSION_LABELS,
  PREFERENCE_REASON_LABELS,
  parseDeclaredSalaryFloor,
  summarizePreferences,
  type PreferenceSignal,
} from '../domain/preferences.ts';
import { formatShortDate } from '../domain/types.ts';

export interface PreferencesPanelProps {
  open: boolean;
  signals: PreferenceSignal[];
  declaredSalary: ReturnType<typeof parseDeclaredSalaryFloor>;
  busy: boolean;
  statusMessage: string | null;
  onOpenChange: (open: boolean) => void;
  triggerRef: React.RefObject<HTMLButtonElement | null>;
  onUndoSignal: (id: string) => Promise<void>;
  onResetAll: () => Promise<void>;
}

const PERIOD_LABELS = { hour: 'per hour', month: 'per month', year: 'per year' };

export function PreferencesPanel({
  open,
  signals,
  declaredSalary,
  busy,
  statusMessage,
  onOpenChange,
  triggerRef,
  onUndoSignal,
  onResetAll,
}: PreferencesPanelProps) {
  const resetDescriptionId = React.useId();
  const closeButton = React.useRef<HTMLButtonElement>(null);
  const resetButton = React.useRef<HTMLButtonElement>(null);
  const cancelResetButton = React.useRef<HTMLButtonElement>(null);
  const restoreResetFocus = React.useRef(false);
  const [confirmingReset, setConfirmingReset] = React.useState(false);
  const undoButtons = React.useRef(new Map<string, HTMLButtonElement>());
  const pendingUndo = React.useRef<{ id: string; index: number } | null>(null);
  const previousCount = React.useRef(signals.length);
  React.useLayoutEffect(() => {
    if (!open || signals.length === 0) {
      setConfirmingReset(false);
      restoreResetFocus.current = false;
    }
    if (!open) {
      pendingUndo.current = null;
    } else if (!busy && pendingUndo.current) {
      const { id, index } = pendingUndo.current;
      pendingUndo.current = null;
      const next = undoButtons.current.get(id)
        ?? undoButtons.current.get(signals[Math.min(index, signals.length - 1)]?.id);
      (next ?? closeButton.current)?.focus();
    } else if (previousCount.current > 0 && signals.length === 0) {
      closeButton.current?.focus();
    }
    previousCount.current = signals.length;
  }, [busy, open, signals]);
  React.useLayoutEffect(() => {
    if (!open) return;
    if (confirmingReset) {
      cancelResetButton.current?.focus();
    } else if (restoreResetFocus.current && signals.length > 0) {
      if (busy) {
        closeButton.current?.focus();
      } else {
        restoreResetFocus.current = false;
        resetButton.current?.focus();
      }
    }
  }, [busy, confirmingReset, open, signals.length]);
  const { amount, currency, period } = declaredSalary;
  const floor = amount !== null && currency && period
    ? new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(amount) + ' ' + PERIOD_LABELS[period]
    : null;
  const weights = React.useMemo(() => summarizePreferences(signals), [signals]);

  return (
    <Modal open={open} onOpenChange={onOpenChange}>
      <ModalContent
        aria-label="Learned preferences"
        onEscapeKeyDown={(event) => {
          if (!confirmingReset) return;
          event.preventDefault();
          restoreResetFocus.current = true;
          setConfirmingReset(false);
        }}
        onCloseAutoFocus={(event) => {
          const trigger = triggerRef.current;
          if (!trigger?.isConnected) return;
          event.preventDefault();
          trigger.focus();
        }}
      >
        <ModalHeader className="border-b border-hairline pb-3">
          <div>
            <ModalTitle>Learned preferences</ModalTitle>
            <ModalDescription>
              See how choices in To review affect job ranking. A few rejections only lower priority.
            </ModalDescription>
          </div>
        </ModalHeader>

        <ModalBody className="flex flex-col gap-6">
          {statusMessage && (
            <p role="status" className="text-xs text-muted-foreground rounded-lg border border-hairline px-3 py-2">
              {statusMessage}
            </p>
          )}

          <section aria-labelledby="pref-salary-heading" className="flex flex-col gap-1.5 rounded-xl border border-hairline p-3">
            <h3 id="pref-salary-heading" className="text-sm font-semibold text-foreground">
              Salary preferences
            </h3>
            {floor ? (
              <p className="text-xs text-muted-foreground">
                Current minimum in your profile: <strong className="text-foreground">{floor}</strong>. Jobs below that minimum move to the end of the queue when they use the same currency and pay interval.
              </p>
            ) : (
              <p className="text-xs text-muted-foreground">
                No salary minimum set. Add an amount, currency, and pay interval in your <a className="underline" href="#/perfil" onClick={() => onOpenChange(false)}>Profile</a>, for example R$5,000 per month.
              </p>
            )}
          </section>

          {signals.length === 0 ? (
            <EmptyState
              className="[&>p]:text-foreground [&>p]:opacity-100"
              title="No learned preferences yet"
              description="Accept or reject jobs in To review to prioritize the ones that fit you best."
            />
          ) : (
            <>
              <section aria-labelledby="pref-weights-heading" className="flex flex-col gap-2">
                <h3 id="pref-weights-heading" className="text-sm font-semibold text-foreground">
                  Active ranking adjustments
                </h3>
                {weights.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    Your current choices balance out and leave the queue order unchanged.
                  </p>
                ) : (
                  <ul className="flex flex-col gap-2">
                    {weights.map((item) => (
                      <li
                        key={`${item.dimension}:${item.value}`}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-hairline px-3 py-2 text-xs"
                      >
                        <div className="flex flex-col gap-0.5">
                          <span className="font-medium text-foreground">{item.label}</span>
                          <span className="text-muted-foreground">
                            {DIMENSION_LABELS[item.dimension]} · {item.acceptCount} accepted, {item.rejectCount} rejected
                          </span>
                        </div>
                        <Badge variant={item.weight > 0 ? 'accent' : 'secondary'}>
                          {item.weight > 0 ? `Higher priority (+${item.weight})` : `Lower priority (${item.weight})`}
                        </Badge>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section aria-labelledby="pref-history-heading" className="flex flex-col gap-2">
                <h3 id="pref-history-heading" className="text-sm font-semibold text-foreground">
                  Choice history ({signals.length})
                </h3>
                <ul className="flex flex-col gap-2">
                  {signals.map((signal, index) => (
                    <li
                      key={signal.id}
                      className="flex flex-wrap items-start justify-between gap-2 rounded-xl border border-hairline px-3 py-2 text-xs"
                    >
                      <div className="flex flex-col gap-0.5 min-w-0">
                        <span className="font-medium text-foreground">{signal.role}</span>
                        <span className="text-muted-foreground">
                          {signal.company} · {formatShortDate(signal.createdAt)}
                        </span>
                        <div className="flex flex-wrap items-center gap-1.5 pt-1">
                          <Badge variant={signal.decision === 'accept' ? 'accent' : 'secondary'}>
                            {signal.decision === 'accept' ? 'Accepted' : 'Rejected'}
                          </Badge>
                          {signal.reason && (
                            <Badge variant="outline">{PREFERENCE_REASON_LABELS[signal.reason]}</Badge>
                          )}
                        </div>
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        ref={(button) => {
                          if (button) undoButtons.current.set(signal.id, button);
                          else undoButtons.current.delete(signal.id);
                        }}
                        size="sm"
                        disabled={busy}
                        aria-label={`Undo choice for ${signal.role}`}
                        onClick={() => {
                          pendingUndo.current = { id: signal.id, index };
                          void onUndoSignal(signal.id);
                        }}
                      >
                        <Undo2 className="size-3.5" />
                        Undo
                      </Button>
                    </li>
                  ))}
                </ul>
              </section>
            </>
          )}
        </ModalBody>

        <ModalFooter
          className={
            confirmingReset
              ? 'flex-col items-stretch gap-3 border-t border-hairline pt-3 sm:flex-col'
              : 'flex-row flex-wrap items-center justify-between gap-2 border-t border-hairline pt-3 sm:justify-between'
          }
        >
          {confirmingReset && signals.length > 0 ? (
            <div role="group" aria-label="Confirm preference reset" className="flex flex-col gap-3">
              <p id={resetDescriptionId} className="text-xs text-foreground">
                Clear all choice history? This permanently removes your choices and reorders the queue.
              </p>
              <div className="flex flex-wrap items-center justify-end gap-2">
                <Button
                  ref={cancelResetButton}
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-describedby={resetDescriptionId}
                  disabled={busy}
                  onClick={() => {
                    restoreResetFocus.current = true;
                    setConfirmingReset(false);
                  }}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  variant="modal-primary"
                  size="sm"
                  className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                  aria-describedby={resetDescriptionId}
                  disabled={busy}
                  onClick={() => {
                    restoreResetFocus.current = true;
                    setConfirmingReset(false);
                    void onResetAll();
                  }}
                >
                  Confirm reset
                </Button>
              </div>
            </div>
          ) : (
            <>
              <Button
                ref={resetButton}
                type="button"
                variant="glass"
                size="sm"
                disabled={busy || signals.length === 0}
                onClick={() => setConfirmingReset(true)}
              >
                <RotateCcw className="size-3.5" />
                Reset preferences
              </Button>
              <Button ref={closeButton} type="button" variant="glass-accent" size="sm" onClick={() => onOpenChange(false)}>
                Close
              </Button>
            </>
          )}
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
