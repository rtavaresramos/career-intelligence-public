import { Accordion } from '@personal-platform/ui';
import type { OnboardingJourney } from '../domain/onboarding-journey.ts';
import type { DocumentVersion, ProfileAction, ProfileState } from '../domain/profile.ts';
import { ProfileDocumentsAccordion } from './profile-documents-accordion.tsx';

interface ProfileLibraryAccordionsProps {
  journey: OnboardingJourney;
  state: ProfileState;
  busy: boolean;
  hasData: boolean;
  canAnalyze: boolean;
  openSections: string[];
  onOpenSectionsChange: (sections: string[]) => void;
  onEditProfile: () => void;
  onOpenDocumentModal: (document?: DocumentVersion) => void;
  onCompareDocuments: () => void;
  onDeleteDocument: (document: DocumentVersion) => void;
  originalPdfUrl?: (id: string) => string;
  onActivate: (action: ProfileAction, trigger?: HTMLButtonElement) => void;
}

export function ProfileLibraryAccordions({
  journey,
  state,
  busy,
  hasData,
  canAnalyze,
  openSections,
  onOpenSectionsChange,
  onEditProfile,
  onOpenDocumentModal,
  onCompareDocuments,
  onDeleteDocument,
  originalPdfUrl,
  onActivate,
}: ProfileLibraryAccordionsProps) {
  return (
    <Accordion
      type="multiple"
      variant="card"
      value={openSections}
      onValueChange={onOpenSectionsChange}
      className="min-w-0"
    >
      <ProfileDocumentsAccordion
        unlocked={journey.unlocks.documents}
        lockReason={journey.lockReasons.documents}
        state={state}
        busy={busy}
        hasProfileData={hasData}
        canAnalyze={canAnalyze}
        onEditProfile={onEditProfile}
        onOpenDocumentModal={onOpenDocumentModal}
        onDeleteDocument={onDeleteDocument}
        originalPdfUrl={originalPdfUrl}
        onCompareDocuments={onCompareDocuments}
        onActivate={onActivate}
      />
    </Accordion>
  );
}
