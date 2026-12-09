import { AccordionContent, AccordionItem, AccordionTrigger, Badge, Button } from '@personal-platform/ui';
import type { DocumentVersion, ProfileAction, ProfileState } from '../domain/profile.ts';
import { DocumentsListSection } from './documents-list-section.tsx';
import { PROFILE_SECTION_TRIGGER_ID } from './profile-section-focus.ts';

interface ProfileDocumentsAccordionProps {
  unlocked: boolean;
  lockReason: string;
  state: ProfileState;
  busy: boolean;
  hasProfileData: boolean;
  canAnalyze: boolean;
  onEditProfile: () => void;
  onOpenDocumentModal: (document?: DocumentVersion) => void;
  onCompareDocuments: () => void;
  onDeleteDocument: (document: DocumentVersion) => void;
  originalPdfUrl?: (id: string) => string;
  onActivate: (action: ProfileAction, trigger?: HTMLButtonElement) => void;
}

export function documentCountLabel(savedCount: number) {
  return savedCount === 0
    ? 'No documents'
    : savedCount === 1 ? '1 saved document' : `${savedCount} saved documents`;
}

export function documentsAccordionLabel(savedCount: number) {
  return `Resumes and cover letters — ${documentCountLabel(savedCount)}. Manage the documents you use to apply`;
}

export function ProfileDocumentsAccordion({
  unlocked,
  lockReason,
  state,
  busy,
  hasProfileData,
  canAnalyze,
  onEditProfile,
  onOpenDocumentModal,
  onCompareDocuments,
  onDeleteDocument,
  originalPdfUrl,
  onActivate,
}: ProfileDocumentsAccordionProps) {
  const summary = documentCountLabel(state.documents.length);

  return (
    <AccordionItem value="documentos">
      <AccordionTrigger
        className="focus-visible:ring-0 focus-visible:outline-solid focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-ring"
        id={PROFILE_SECTION_TRIGGER_ID.documentos}
        aria-label={documentsAccordionLabel(state.documents.length)}
        aria-describedby={unlocked ? undefined : 'documents-lock-reason'}
      >
        <span className="flex min-w-0 flex-col items-start gap-1">
          <span className="flex min-w-0 flex-wrap items-center gap-2">
            <span>Resumes and cover letters</span>
            {unlocked ? (
              <Badge variant="outline" className="font-mono tabular-nums">{summary}</Badge>
            ) : (
              <Badge variant="outline">Locked</Badge>
            )}
          </span>
          <span className="text-xs font-normal text-muted-foreground [overflow-wrap:anywhere]">
            Manage the documents you use to apply
          </span>
        </span>
      </AccordionTrigger>
      {!unlocked && (
        <div className="flex flex-col items-start gap-3 px-4 pb-4">
          <p id="documents-lock-reason" className="text-xs text-foreground sm:text-sm [overflow-wrap:anywhere]">
            {lockReason}
          </p>
          <Button variant="glass-accent" onClick={onEditProfile}>
            {hasProfileData ? 'Edit profile' : 'Create profile'}
          </Button>
        </div>
      )}
      {unlocked && (
        <AccordionContent className="flex flex-col gap-3 pt-3">
          <DocumentsListSection
            state={state}
            busy={busy}
            onOpenDocumentModal={onOpenDocumentModal}
            onDeleteDocument={onDeleteDocument}
            originalPdfUrl={originalPdfUrl}
            onActivate={onActivate}
          />
          {canAnalyze && (
            <div className="flex flex-col items-start gap-2">
              <p className="text-xs text-muted-foreground">
                Paste a job description or choose a saved application.
              </p>
              <Button type="button" variant="glass" size="sm" onClick={onCompareDocuments}>
                Compare with a job
              </Button>
            </div>
          )}
        </AccordionContent>
      )}
    </AccordionItem>
  );
}
