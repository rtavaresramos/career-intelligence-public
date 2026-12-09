import {
  Button,
  Modal,
  ModalContent,
  ModalDescription,
  ModalFooter,
  ModalHeader,
  ModalTitle,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@personal-platform/ui';
import * as React from 'react';
import {
  PREFERENCE_REASONS,
  PREFERENCE_REASON_LABELS,
  type PreferenceReason,
} from '../domain/preferences.ts';
import type { JobApplication } from '../domain/types.ts';

const NONE_REASON = '__none__';

export interface TriageRejectModalProps {
  job: JobApplication | null;
  submitting: boolean;
  feedback: string | null;
  returnFocusTo?: HTMLElement | null;
  getFallbackFocus: () => HTMLElement | null;
  onCancel: () => void;
  onConfirm: (job: JobApplication, reason: PreferenceReason | null) => Promise<void>;
}

export function TriageRejectModal({
  job,
  submitting,
  feedback,
  returnFocusTo,
  getFallbackFocus,
  onCancel,
  onConfirm,
}: TriageRejectModalProps) {
  const [selectedReason, setSelectedReason] = React.useState<PreferenceReason | null>(null);

  React.useEffect(() => {
    if (job) setSelectedReason(null);
  }, [job]);

  return (
    <Modal open={Boolean(job)} onOpenChange={(open) => { if (!open && !submitting) onCancel(); }}>
      <ModalContent
        className="max-w-md"
        onCloseAutoFocus={(event) => {
          const target = returnFocusTo?.isConnected ? returnFocusTo : getFallbackFocus();
          if (!target) return;
          event.preventDefault();
          target.focus();
        }}
      >
        <ModalHeader>
          <ModalTitle>Reject this job?</ModalTitle>
          <ModalDescription>
            {job
              ? `${job.role} at ${job.company} will move to Rejected. Optionally select a reason to help rank future jobs.`
              : ''}
          </ModalDescription>
        </ModalHeader>

        <div className="flex flex-col gap-2 py-2">
          <label
            id="triage-reject-reason-label"
            htmlFor="triage-reject-reason"
            className="text-sm font-medium text-foreground"
          >
            Reason (optional)
          </label>
          <Select
            value={selectedReason ?? NONE_REASON}
            disabled={submitting}
            onValueChange={(value) => setSelectedReason(value === NONE_REASON ? null : (value as PreferenceReason))}
          >
            <SelectTrigger id="triage-reject-reason" aria-labelledby="triage-reject-reason-label">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NONE_REASON}>No reason</SelectItem>
              {PREFERENCE_REASONS.map((reason) => (
                <SelectItem key={reason} value={reason}>
                  {PREFERENCE_REASON_LABELS[reason]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-xs text-muted-foreground">
            One or two rejections lower the priority gradually. You can undo either choice in Preferences.
          </p>
        </div>

        {feedback && <p role="alert" className="text-sm">{feedback}</p>}
        <ModalFooter>
          <Button type="button" variant="ghost" onClick={onCancel} disabled={submitting}>
            Cancel
          </Button>
          <Button
            type="button"
            variant="modal-primary"
            disabled={submitting}
            optimisticStatus={submitting ? 'pending' : 'idle'}
            onClick={() => {
              if (job) void onConfirm(job, selectedReason);
            }}
          >
            Confirm rejection
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
