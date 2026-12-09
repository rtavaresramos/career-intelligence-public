import {
  Button,
  Modal,
  ModalContent,
  ModalDescription,
  ModalFooter,
  ModalHeader,
  ModalTitle,
} from '@personal-platform/ui';
import * as React from 'react';
import type { JobApplication } from '../domain/types.ts';

export interface DeleteConfirmModalProps {
  job: JobApplication | null;
  deleting: boolean;
  returnFocusTo?: HTMLElement | null;
  onCancel: () => void;
  onConfirm: (job: JobApplication) => Promise<void>;
}

export function DeleteConfirmModal({
  job,
  deleting,
  returnFocusTo,
  onCancel,
  onConfirm,
}: DeleteConfirmModalProps) {
  return (
    <Modal open={Boolean(job)} onOpenChange={(open) => (!open ? onCancel() : undefined)}>
      <ModalContent className="max-w-md" onCloseAutoFocus={(event) => {
        if (!returnFocusTo?.isConnected) return;
        event.preventDefault();
        returnFocusTo.focus();
      }}>
        <ModalHeader>
          <ModalTitle>Permanently delete this job?</ModalTitle>
          <ModalDescription>
            {job
              ? `The job "${job.role}" at ${job.company} and its linked history will be removed.`
              : ''}
          </ModalDescription>
        </ModalHeader>

        <ModalFooter>
          <Button type="button" variant="ghost" onClick={onCancel} disabled={deleting}>
            Cancel
          </Button>
          <Button
            type="button"
            variant="modal-primary"
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            optimisticStatus={deleting ? 'pending' : 'idle'}
            onClick={() => {
              if (job) void onConfirm(job);
            }}
          >
            Confirm deletion
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
