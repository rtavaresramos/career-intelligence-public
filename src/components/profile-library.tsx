import { formatProfileSalary, formatProfileWork } from '../domain/profile-preferences.ts';
import { Banner, Button, EmptyState } from '@personal-platform/ui';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import {
  evaluateOnboardingJourney,
  type OnboardingJourney,
} from '../domain/onboarding-journey.ts';
import type { ProfileSection } from '../domain/career-routes.ts';
import type { PdfExtractorPort } from '../domain/pdf/contract.ts';
import {
  desiredPositions,
  emptyProfileState,
  type DocumentVersion,
  type Evidence,
  type Profile,
  type ProfileAction,
  type ProfileRepository,
  type ProfileState,
  type ProfileSummary,
} from '../domain/profile.ts';
import { readOriginalPdf } from './pdf-field.tsx';
import type { DocumentModalProps } from './document-modal.tsx';
import { ProfileCompletionCard } from './profile-completion-card.tsx';
import { ProfileDangerZone } from './profile-danger-zone.tsx';
import { ProfileEditorModal } from './profile-editor-modal.tsx';
import { ProfileEvidenceSection } from './profile-evidence-section.tsx';
import { ProfileLibraryAccordions } from './profile-library-accordions.tsx';
import { ProfileLibraryGrid } from './profile-library-grid.tsx';
import { ProfileLibraryModals, type ProfileEditor } from './profile-library-modals.tsx';
import { focusEvidenceSection, focusProfileSection } from './profile-section-focus.ts';
import { CI_TAP, CiStatus } from '../motion.ts';
import { ProfileSummaryCard } from './profile-summary-card.tsx';
import { RoleSuggestionsPrototypeSlot } from './role-suggestions-prototype-slot.tsx';

interface ProfileLibraryProps {
  repository: ProfileRepository;
  openSection?: ProfileSection | null;
  pdfExtractor?: PdfExtractorPort;
  journey?: OnboardingJourney;
  hasEvaluation: boolean;
  onCompareDocuments: () => void;
  onStateChange?: (state: ProfileState) => void;
  triagePreferences?: ReactNode;
}

export function ProfileLibrary({
  repository,
  openSection,
  pdfExtractor,
  journey: externalJourney,
  hasEvaluation,
  onCompareDocuments,
  onStateChange,
  triagePreferences,
}: ProfileLibraryProps) {
  const [state, setState] = useState<ProfileState>();
  const [loadError, setLoadError] = useState(false);
  const [reload, setReload] = useState(0);
  const [editor, setEditor] = useState<ProfileEditor>();
  const [selectedDocument, setSelectedDocument] = useState<DocumentVersion>();
  const [selectedEvidence, setSelectedEvidence] = useState<Evidence>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [profile, setProfile] = useState<Profile>(emptyProfileState().profile);
  const [cv, setCv] = useState('');
  const [evidence, setEvidence] = useState('');
  const [fromPdf, setFromPdf] = useState(false);
  const [profilePdf, setProfilePdf] = useState<File>();
  const [pdfBusy, setPdfBusy] = useState(false);
  const [openSections, setOpenSections] = useState<string[]>(() => openSection ? [openSection] : []);
  const heading = useRef<HTMLHeadingElement>(null);
  const editorTrigger = useRef<HTMLElement>(null);
  const noticeElement = useRef<HTMLDivElement>(null);
  const focusAfterSave = useRef<{ versionId?: string } | null>(null);
  const deepLinkFocus = useRef<{ section: ProfileSection; done: boolean } | null>(null);

  useEffect(() => {
    if (!openSection) {
      deepLinkFocus.current = null;
      return;
    }
    setOpenSections((current) => current.includes(openSection) ? current : [...current, openSection]);
    if (deepLinkFocus.current?.section === openSection && deepLinkFocus.current.done) return;
    deepLinkFocus.current = { section: openSection, done: false };
    let active = true;
    // Runs after App's useRouteFocus, and retries once the profile state renders the trigger.
    queueMicrotask(() => {
      if (!active || deepLinkFocus.current?.section !== openSection) return;
      if (focusProfileSection(openSection)) {
        deepLinkFocus.current = { section: openSection, done: true };
      }
    });
    return () => { active = false; };
  }, [openSection, state]);

  useLayoutEffect(() => {
    const target = focusAfterSave.current;
    if (!target) return;
    focusAfterSave.current = null;
    const destination = target.versionId
      ? document.getElementById(`active-version-${target.versionId}`)
      : noticeElement.current;
    destination?.focus();
  }, [state]);

  function restoreFocus(event: Event) {
    event.preventDefault();
    const trigger = editorTrigger.current;
    const target = trigger?.isConnected ? trigger : heading.current;
    target?.focus();
  }

  useEffect(() => {
    let active = true;
    setLoadError(false);
    repository.read()
      .then((saved) => {
        if (!active) return;
        setState(saved);
        onStateChange?.(saved);
      })
      .catch(() => { if (active) setLoadError(true); });
    return () => { active = false; };
  }, [repository, reload, onStateChange]);

  function openEditor(next?: ProfileEditor, item?: Evidence, selected?: DocumentVersion) {
    if (next && document.activeElement instanceof HTMLElement) {
      editorTrigger.current = document.activeElement;
    }
    setError('');
    setNotice('');
    setProfile(state?.profile ?? emptyProfileState().profile);
    setCv('');
    setSelectedEvidence(item);
    setSelectedDocument(selected);
    setProfilePdf(undefined);
    setEvidence(item?.text ?? '');
    setFromPdf(false);
    setPdfBusy(false);
    setEditor(next);
  }

  async function save(action: ProfileAction, trigger?: HTMLButtonElement, pdf?: File) {
    if (busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      if (pdf && repository.originalPdfUrl && (action.type === 'document' || action.type === 'updateDocument' || action.type === 'save')) {
        const originalPdf = await readOriginalPdf(pdf);
        action = { ...action, originalPdf };
      }
      const saved = await repository.change(action);
      const focus = document.activeElement;
      if (trigger && (focus === trigger || focus === document.body)) {
        if (action.type === 'activate') {
          focusAfterSave.current = { versionId: action.id };
        } else if (action.type === 'erase' && !saved.cleanupPending) {
          focusAfterSave.current = {};
        }
      }
      setState(saved);
      onStateChange?.(saved);
      setEditor(undefined);
      setNotice(
        action.type === 'erase'
          ? (saved.cleanupPending ? '' : 'Profile and documents deleted.')
          : (action.type === 'save' || action.type === 'updateSummary') ? 'Profile saved.'
          : action.type === 'addEvidence' ? 'Achievements saved.'
          : action.type === 'updateEvidence' ? 'Achievement updated.'
          : action.type === 'removeEvidence' ? 'Achievement deleted.'
          : action.type === 'document' ? 'Document saved.'
          : action.type === 'updateDocument' ? 'Document updated.'
          : action.type === 'removeDocument' ? 'Document deleted.'
          : 'Document set as the default.',
      );
      setCv('');
      setEvidence('');
      setProfile(saved.profile);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Try saving again.');
    } finally {
      setBusy(false);
    }
  }

  function saveEvidence() {
    if (editor === 'add-evidence') {
      void save({ type: 'addEvidence', text: evidence });
    } else if (editor === 'edit-evidence' && selectedEvidence) {
      void save({ type: 'updateEvidence', id: selectedEvidence.id, text: evidence });
    } else if (editor === 'delete-evidence' && selectedEvidence) {
      void save({ type: 'removeEvidence', id: selectedEvidence.id });
    }
  }

  if (loadError) return (
    <main id="main-content" tabIndex={-1} aria-label="Profile" className="outline-none">
      <EmptyState title="Could not load the profile" action={{ label: 'Try again', onClick: () => setReload(reload + 1) }} />
    </main>
  );
  if (!state) return <main id="main-content" tabIndex={-1} aria-label="Profile" className="outline-none"><CiStatus label="Loading profile…" /></main>;

  const positions = desiredPositions(state.profile);
  const savedCv = state.documents.find((document) => document.id === state.activeDocuments.cv)?.text ?? '';
  const salary = formatProfileSalary(state.profile);
  const work = formatProfileWork(state.profile);
  const hasData = state.documents.length > 0 || state.evidence.length > 0 || Boolean(salary || work)
    || Object.values(state.profile).some((value) => typeof value === 'string' && Boolean(value));
  const journey = externalJourney ?? evaluateOnboardingJourney({
    profileState: state,
    enabledSourcesCount: 0,
    applicationsCount: 0,
    mode: 'personal',
  });
  const navigateTo = (href: string) => { window.location.hash = href; };
  const saveSummary = (summary: ProfileSummary) => { void save({ type: 'updateSummary', summary }); };
  const saveDocument: DocumentModalProps['onSave'] = ({ kind, title, text, sourceKind, file }) => save(
    selectedDocument
      ? { type: 'updateDocument', id: selectedDocument.id, title, text, sourceKind }
      : { type: 'document', kind, title, text, sourceKind },
    undefined,
    file,
  );
  const viewEvidence = () => { focusEvidenceSection(); };

  return (
    <main id="main-content" tabIndex={-1} aria-label="Profile" className="flex w-full min-w-0 flex-col gap-5 outline-none">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h2 ref={heading} tabIndex={-1} className="text-2xl font-semibold">Profile</h2>
      </header>

      {notice && <Banner ref={noticeElement} variant="success" dismissible={false} tabIndex={-1}>{notice}</Banner>}
      {error && !editor && <Banner variant="danger">{error}</Banner>}
      {state.cleanupPending && (
        <Banner variant="warning">
          <div className="flex flex-wrap items-center gap-3">
            The profile and documents were removed from the list. Local file cleanup is still pending.
            <Button disabled={busy} className={CI_TAP} onClick={event => void save({ type: 'erase' }, event.currentTarget)}>Finish deletion</Button>
          </div>
        </Banner>
      )}

      <ProfileLibraryGrid
        summary={(
          <div className="min-w-0">
            <ProfileSummaryCard
              positions={positions}
              salary={salary}
              work={work}
              hasData={hasData}
              cleanupPending={state.cleanupPending}
              onEdit={() => openEditor(hasData ? 'edit-profile' : 'profile')}
            />
          </div>
        )}
        triagePreferences={triagePreferences}
        evidence={(
          <ProfileEvidenceSection
            evidence={state.evidence}
            busy={busy}
            cleanupPending={state.cleanupPending}
            onAdd={() => openEditor('add-evidence')}
            onEdit={(item) => openEditor('edit-evidence', item)}
            onRequestDelete={(item) => openEditor('delete-evidence', item)}
          />
        )}
        suggestions={<RoleSuggestionsPrototypeSlot />}
        progress={(
          <ProfileCompletionCard
            journey={journey}
            profileState={state}
            hasData={hasData}
            cleanupPending={state.cleanupPending}
            savingProfile={busy}
            onChangeImage={async (kind, dataUrl) => {
              setBusy(true);
              try {
                const saved = await repository.change({ type: 'profileImage', kind, dataUrl });
                setState(saved);
                onStateChange?.(saved);
              } finally {
                setBusy(false);
              }
            }}
            onCreateProfile={() => openEditor('profile')}
            onViewEvidence={viewEvidence}
            onNavigate={navigateTo}
          />
        )}
        accordions={(
          <ProfileLibraryAccordions
            journey={journey}
            state={state}
            busy={busy}
            hasData={hasData}
            canAnalyze={hasEvaluation && journey.unlocks.grader}
            openSections={openSections}
            onOpenSectionsChange={setOpenSections}
            onEditProfile={() => openEditor(hasData ? 'edit-profile' : 'profile')}
            onOpenDocumentModal={(item) => openEditor('document', undefined, item)}
            onDeleteDocument={(item) => openEditor('delete-document', undefined, item)}
            originalPdfUrl={repository.originalPdfUrl}
            onCompareDocuments={onCompareDocuments}
            onActivate={(action, trigger) => void save(action, trigger)}
          />
        )}
      />

      {hasData && !state.cleanupPending && (
        <ProfileDangerZone busy={busy} onRequestErase={() => openEditor('erase')} />
      )}

      <ProfileLibraryModals
        editor={editor}
        state={state}
        profile={profile}
        setProfile={setProfile}
        savedCv={savedCv}
        cv={cv}
        setCv={setCv}
        evidence={evidence}
        setEvidence={setEvidence}
        fromPdf={fromPdf}
        setFromPdf={setFromPdf}
        pdfBusy={pdfBusy}
        setPdfBusy={setPdfBusy}
        pdfExtractor={pdfExtractor}
        selectedEvidence={selectedEvidence}
        selectedDocument={selectedDocument}
        onProfilePdf={setProfilePdf}
        keepsOriginal={Boolean(repository.originalPdfUrl)}
        busy={busy}
        error={error}
        onClose={() => openEditor(undefined)}
        onCloseAutoFocus={restoreFocus}
        onSave={(action) => save(action, undefined, action.type === 'save' && action.sourceKind === 'pdf' ? profilePdf : undefined)}
        onSaveSummary={saveSummary}
        onSaveDocument={saveDocument}
        onSaveEvidence={saveEvidence}
      />
    </main>
  );
}

