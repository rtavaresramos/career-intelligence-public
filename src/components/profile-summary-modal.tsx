import {
  Banner, Button, Modal, ModalBody, ModalContent, ModalDescription, ModalFooter, ModalHeader, ModalTitle,
} from '@personal-platform/ui';
import { useRef, useState } from 'react';
import { profileSalaryError } from '../domain/profile-preferences.ts';
import type { Profile, ProfileSummary } from '../domain/profile.ts';
import { DesiredPositionsFields } from './desired-positions-fields.tsx';
import { ProfilePreferenceFields } from './profile-preference-fields.tsx';

export function ProfileSummaryModal({
  profile, savedProfile, setProfile, cv, busy, error, onClose, onCloseAutoFocus, onSave,
}: {
  profile: Profile;
  savedProfile: Profile;
  setProfile: (profile: Profile) => void;
  cv: string;
  busy: boolean;
  error: string;
  onClose: () => void;
  onCloseAutoFocus: (event: Event) => void;
  onSave: (summary: ProfileSummary) => void;
}) {
  const title = useRef<HTMLHeadingElement>(null);
  const [confirmingDiscard, setConfirmingDiscard] = useState(false);

  function requestClose() {
    if (busy) return;
    if (profile !== savedProfile) setConfirmingDiscard(true);
    else onClose();
  }

  return (
    <Modal open onOpenChange={(open) => { if (!open) requestClose(); }}>
      <ModalContent
        onCloseAutoFocus={onCloseAutoFocus}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          title.current?.focus({ preventScroll: true });
        }}
      >
        <ModalHeader>
          <ModalTitle ref={title} tabIndex={-1} className="outline-none">Edit profile</ModalTitle>
          <ModalDescription>Update your desired positions and work preferences.</ModalDescription>
        </ModalHeader>
        <ModalBody className="grid gap-5">
          <DesiredPositionsFields profile={profile} setProfile={setProfile} />
          <ProfilePreferenceFields profile={profile} setProfile={setProfile} cv={cv} />
        </ModalBody>
        {error && <Banner variant="danger" role="alert">{error}</Banner>}
        {confirmingDiscard ? (
          <>
            <p role="status" className="text-sm text-foreground">Discard changes?</p>
            <ModalFooter className="gap-2">
              <Button type="button" variant="glass" onClick={() => setConfirmingDiscard(false)}>Keep editing</Button>
              <Button type="button" variant="modal-primary" className="bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={onClose}>Discard</Button>
            </ModalFooter>
          </>
        ) : (
          <ModalFooter className="gap-2">
            <Button
              type="button"
              variant="modal-primary"
              disabled={busy || Boolean(profileSalaryError(profile))}
              optimisticStatus={busy ? 'pending' : 'idle'}
              onClick={() => {
                const { targetRole, targetRoles, salaryRange, salaryPreference, locationFilter, workPreference } = profile;
                onSave({ targetRole, targetRoles, salaryRange, salaryPreference, locationFilter, workPreference });
              }}
            >
              Save changes
            </Button>
          </ModalFooter>
        )}
      </ModalContent>
    </Modal>
  );
}
