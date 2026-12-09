import * as React from 'react';
import { MultiStepModal } from '@personal-platform/ui';
import type { PdfExtractorPort } from '../domain/pdf/contract.ts';
import type { DocumentVersion, Evidence, Profile, ProfileAction, ProfileState, ProfileSummary } from '../domain/profile.ts';
import { DocumentModal, type DocumentModalProps } from './document-modal.tsx';
import { ProfileEraseModal } from './profile-danger-zone.tsx';
import { ProfileEditorModal } from './profile-editor-modal.tsx';
import { ProfileEvidenceModal } from './profile-evidence-modal.tsx';
import { ProfileSummaryModal } from './profile-summary-modal.tsx';

export type ProfileEditor =
  | 'profile'
  | 'edit-profile'
  | 'document'
  | 'delete-document'
  | 'erase'
  | 'add-evidence'
  | 'edit-evidence'
  | 'delete-evidence';

interface ProfileLibraryModalsProps {
  editor?: ProfileEditor;
  state: ProfileState;
  profile: Profile;
  setProfile: React.Dispatch<React.SetStateAction<Profile>>;
  savedCv: string;
  cv: string;
  setCv: React.Dispatch<React.SetStateAction<string>>;
  evidence: string;
  setEvidence: React.Dispatch<React.SetStateAction<string>>;
  fromPdf: boolean;
  setFromPdf: React.Dispatch<React.SetStateAction<boolean>>;
  pdfBusy: boolean;
  setPdfBusy: React.Dispatch<React.SetStateAction<boolean>>;
  pdfExtractor?: PdfExtractorPort;
  selectedEvidence?: Evidence;
  selectedDocument?: DocumentVersion;
  keepsOriginal: boolean;
  onProfilePdf: (file?: File) => void;
  busy: boolean;
  error: string;
  onClose: () => void;
  onCloseAutoFocus: (event: Event) => void;
  onSave: (action: ProfileAction) => Promise<void>;
  onSaveSummary: (summary: ProfileSummary) => void;
  onSaveDocument: DocumentModalProps['onSave'];
  onSaveEvidence: () => void;
}

export function ProfileLibraryModals({
  editor,
  state,
  profile,
  setProfile,
  savedCv,
  cv,
  setCv,
  evidence,
  setEvidence,
  fromPdf,
  setFromPdf,
  pdfBusy,
  setPdfBusy,
  pdfExtractor,
  selectedEvidence,
  selectedDocument,
  keepsOriginal,
  onProfilePdf,
  busy,
  error,
  onClose,
  onCloseAutoFocus,
  onSave,
  onSaveSummary,
  onSaveDocument,
  onSaveEvidence,
}: ProfileLibraryModalsProps) {
  return (
    <>
      {editor === 'edit-profile' && (
        <ProfileSummaryModal
          profile={profile}
          savedProfile={state.profile}
          setProfile={setProfile}
          cv={savedCv}
          busy={busy}
          error={error}
          onClose={onClose}
          onCloseAutoFocus={onCloseAutoFocus}
          onSave={onSaveSummary}
        />
      )}
      {editor === 'profile' && (
        <ProfileEditorModal
          profile={profile}
          setProfile={setProfile}
          cv={cv}
          setCv={setCv}
          evidence={evidence}
          setEvidence={setEvidence}
          fromPdf={fromPdf}
          setFromPdf={setFromPdf}
          pdfBusy={pdfBusy}
          setPdfBusy={setPdfBusy}
          savedProfile={state.profile}
          savedCv={savedCv}
          busy={busy}
          error={error}
          pdfExtractor={pdfExtractor}
          keepsOriginal={keepsOriginal}
          onProfilePdf={onProfilePdf}
          onClose={onClose}
          onCloseAutoFocus={onCloseAutoFocus}
          onSave={() => void onSave({ type: 'save', profile, baseCv: cv, evidence, sourceKind: fromPdf ? 'pdf' : undefined })}
        />
      )}
      {(editor === 'add-evidence' || editor === 'edit-evidence' || editor === 'delete-evidence') && (
        <ProfileEvidenceModal
          mode={editor}
          item={selectedEvidence}
          text={evidence}
          setText={setEvidence}
          busy={busy}
          error={error}
          onClose={onClose}
          onCloseAutoFocus={onCloseAutoFocus}
          onSave={onSaveEvidence}
        />
      )}
      {editor === 'document' && (
        <DocumentModal
          document={selectedDocument}
          keepsOriginal={keepsOriginal}
          busy={busy}
          error={error}
          pdfExtractor={pdfExtractor}
          onClose={onClose}
          onCloseAutoFocus={onCloseAutoFocus}
          onSave={onSaveDocument}
        />
      )}
      {editor === 'delete-document' && selectedDocument && (
        <MultiStepModal
          open
          title="Delete document?"
          description={`“${selectedDocument.title}” and its original PDF, if saved, will be removed from your library. Past analyses remain available.`}
          busy={busy}
          error={error}
          primaryLabel="Delete document"
          primaryTone="danger"
          onPrimary={() => void onSave({ type: 'removeDocument', id: selectedDocument.id })}
          onOpenChange={(open) => { if (!open) onClose(); }}
          onCloseAutoFocus={onCloseAutoFocus}
        >
          {state.activeDocuments[selectedDocument.kind] === selectedDocument.id && (
            <p className="text-sm text-muted-foreground">If another eligible document of this type is available, the most recent one becomes the default.</p>
          )}
        </MultiStepModal>
      )}
      {editor === 'erase' && (
        <ProfileEraseModal
          state={state}
          busy={busy}
          error={error}
          onClose={onClose}
          onCloseAutoFocus={onCloseAutoFocus}
          onConfirm={() => void onSave({ type: 'erase' })}
        />
      )}
    </>
  );
}
