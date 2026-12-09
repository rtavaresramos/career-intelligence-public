import { MultiStepModal, Textarea } from '@personal-platform/ui';
import { EVIDENCE_TEXT_LIMIT, splitEvidence, type Evidence } from '../domain/profile.ts';

export const EVIDENCE_PASTE_HINT = 'To paste several achievements, put each one on a separate line with a number or bullet.';

export function ProfileEvidenceModal({
  mode,
  item,
  text,
  setText,
  busy,
  error,
  onClose,
  onCloseAutoFocus,
  onSave,
}: {
  mode: 'add-evidence' | 'edit-evidence' | 'delete-evidence';
  item?: Evidence;
  text: string;
  setText: (text: string) => void;
  busy: boolean;
  error: string;
  onClose: () => void;
  onCloseAutoFocus: (event: Event) => void;
  onSave: () => void;
}) {
  const deleting = mode === 'delete-evidence';
  const adding = mode === 'add-evidence';
  const count = adding ? splitEvidence(text).length : 0;

  return (
    <MultiStepModal
      open
      onOpenChange={(open) => { if (!open) onClose(); }}
      onCloseAutoFocus={onCloseAutoFocus}
      title={deleting ? 'Delete this achievement?' : adding ? 'Add achievements' : 'Edit achievement'}
      description={deleting ? 'This achievement will be removed from your profile.' : undefined}
      primaryLabel={deleting ? 'Delete achievement' : count > 1 ? `Save ${count} achievements` : 'Save achievement'}
      primaryDisabled={!deleting && !text.trim()}
      primaryTone={deleting ? 'danger' : 'default'}
      cancelLabel={deleting ? 'Cancel' : undefined}
      dirty={!deleting && text !== (item?.text ?? '')}
      onPrimary={onSave}
      error={error}
      busy={busy}
    >
      {deleting ? (
        <p className="whitespace-pre-wrap break-words text-sm">{item?.text}</p>
      ) : (
        <label className="grid gap-1.5 text-sm font-medium text-foreground">
          {adding ? 'Projects, deliverables, and outcomes' : 'Project, deliverable, or outcome'}
          <Textarea
            value={text}
            maxLength={EVIDENCE_TEXT_LIMIT}
            rows={6}
            disabled={busy}
            aria-describedby={adding ? 'evidence-paste-hint' : undefined}
            onChange={event => setText(event.target.value)}
          />
          {adding && <span id="evidence-paste-hint" className="font-normal text-muted-foreground">{EVIDENCE_PASTE_HINT}</span>}
        </label>
      )}
    </MultiStepModal>
  );
}
