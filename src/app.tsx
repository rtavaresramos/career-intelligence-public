import { Banner } from '@personal-platform/ui';
import * as React from 'react';
import { AppViewSwitch } from './components/app-view-switch.tsx';
import { useApplicationActions } from './hooks/use-application-actions.ts';
import { useOnboardingState } from './hooks/use-onboarding-state.ts';
import { useRouteFocus } from './hooks/use-route-focus.ts';
import { CareerNavigation } from './components/career-navigation.tsx';
import { BoardHeader } from './components/board-header.tsx';
import type { EvaluationRepository } from './domain/grader/schema.ts';
import { DeleteConfirmModal } from './components/delete-confirm-modal.tsx';
import { DiagnosticOnboardingModal } from './components/diagnostic-onboarding-modal.tsx';
import { useJobDetailNavigation } from './components/job-detail.tsx';
import { JobSources } from './components/job-sources.tsx';
import { JobModal } from './components/job-modal.tsx';
import type { JobPreparationProps } from './components/job-preparation.tsx';
import {
  CAREER_TRACK_META,
  readDiagnosticDismissed,
  readDiagnosticProfile,
  type DiagnosticProfile,
} from './domain/ai-field-guide.ts';
import type { ExcitementRating, HrScreenPlaybook } from './domain/hr-screen-playbook.ts';
import type { HiringContact } from './domain/hiring-contact.ts';
import { summarizeJobDescriptionDeterministic } from './domain/jd-summary.ts';
import type { PreparationDraft } from './domain/prepared-documents.ts';
import { withDesiredPositions, type ProfileRepository } from './domain/profile.ts';
import type { RoadmapRepository } from './domain/roadmap.ts';
import type { PdfExtractorPort } from './domain/pdf/contract.ts';
import type { PreferenceSignal } from './domain/preferences.ts';
import {
  aliasRedirectForRoute,
  BOARD_ROUTE,
  SOURCES_ROUTE,
  GRADER_ROUTE,
  navHrefForRoute,
  OVERVIEW_ROUTE,
  readRoute,
  replaceRoute,
} from './domain/career-routes.ts';
import {
  type CreateJobInput,
  type JobApplication,
  type JobStatus,
  type StorageRepository,
} from './domain/types.ts';

type BoardViewMode = 'kanban' | 'table';

function parseRouteId(hash: string): string | null {
  const match = hash.match(/^#\/vagas\/([^/?#]+)/);
  try {
    return match ? decodeURIComponent(match[1]) : null;
  } catch {
    return null;
  }
}

export interface AppProps {
  repository: StorageRepository;
  profileRepository?: ProfileRepository;
  roadmapRepository?: RoadmapRepository;
  evaluationRepository?: EvaluationRepository;
  pdfExtractor?: PdfExtractorPort;
  optimizeResume?: JobPreparationProps['optimizeResume'];
}

export function App({ repository, profileRepository, roadmapRepository, evaluationRepository, pdfExtractor, optimizeResume }: AppProps) {
  const [routeState, setRouteState] = React.useState(readRoute);
  const route = routeState.route;
  // Survives the onboarding redirect so a bare URL remains part of the first load.
  const firstRoute = React.useRef(routeState);
  const entryRoute = firstRoute.current.entry ? firstRoute.current.route : null;
  const firstLoad = React.useRef(true);
  React.useEffect(() => { firstLoad.current = false; }, []);
  const [redirectNotice, setRedirectNotice] = React.useState<string | null>(null);
  const [lockedNotice, setLockedNotice] = React.useState<string | null>(null);
  const [analysisJobId, setAnalysisJobId] = React.useState('');
  const [analysisFocusToken, setAnalysisFocusToken] = React.useState(0);
  const [applications, setApplications] = React.useState<JobApplication[]>([]);
  const [preferenceSignals, setPreferenceSignals] = React.useState<PreferenceSignal[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [query, setQuery] = React.useState('');
  const [viewMode, setViewMode] = React.useState<BoardViewMode>('kanban');
  const activeRouteId = parseRouteId(route);

  const onboarding = useOnboardingState({
    repository,
    profileRepository,
    applicationsCount: applications.length,
    loading,
    route,
    entry: routeState.entry,
  });
  const declaredProfile = onboarding.profileState?.profile;
  const isBoardActivity = route === BOARD_ROUTE || route === '#/index.html' || route === OVERVIEW_ROUTE;
  useRouteFocus(route);

  const [modalOpen, setModalOpen] = React.useState(false);
  const [modalMode, setModalMode] = React.useState<'create' | 'edit' | 'capture'>('create');
  const [modalInitialStatus, setModalInitialStatus] = React.useState<JobStatus>('Para avaliar');
  const modalTrigger = React.useRef<HTMLElement | null>(null);
  const [editingJob, setEditingJob] = React.useState<JobApplication | null>(null);
  const deleteTriggerRef = React.useRef<HTMLElement | null>(null);
  const [deleteTarget, setDeleteTarget] = React.useState<JobApplication | null>(null);
  const [diagnosticOpen, setDiagnosticOpen] = React.useState(false);
  const diagnosticCheckedRef = React.useRef(false);
  const [toastMessage, setToastMessage] = React.useState<string | null>(null);
  const toastTimerRef = React.useRef<number | null>(null);

  React.useEffect(() => {
    if (diagnosticCheckedRef.current || loading || !onboarding.profileState) return;
    diagnosticCheckedRef.current = true;
    const isTrulyEmpty =
      repository.mode === 'personal'
      && applications.length === 0
      && !declaredProfile?.targetRole?.trim()
      && !(onboarding.profileState.documents?.length)
      && !(onboarding.profileState.evidence?.length);
    if (isTrulyEmpty && !readDiagnosticProfile() && !readDiagnosticDismissed()) {
      setDiagnosticOpen(true);
    }
  }, [loading, onboarding.profileState, repository.mode, applications.length, declaredProfile?.targetRole]);

  const handleDiagnosticComplete = async (
    result: DiagnosticProfile,
    options: { prefillEmptyProfile: boolean; appendRoadmapMilestones: boolean },
  ) => {
    if (options.prefillEmptyProfile && profileRepository && onboarding.profileState) {
      const current = onboarding.profileState.profile;
      const mergedRole = current.targetRole?.trim()
        ? current
        : withDesiredPositions(current, [result.targetRole]);
      const nextProfile = {
        ...mergedRole,
        skills: mergedRole.skills?.trim() ? mergedRole.skills : result.coreTools.join(', '),
      };
      if (nextProfile.targetRole !== current.targetRole || nextProfile.skills !== current.skills) {
        const saved = await profileRepository.change({ type: 'save', profile: nextProfile });
        onboarding.syncOnboarding(saved);
      }
    }
    let addedMilestones = 0;
    if (options.appendRoadmapMilestones && roadmapRepository) {
      try {
        const res = await roadmapRepository.appendAiTransitionMilestones();
        addedMilestones = res.addedCount;
      } catch {
        // Non-blocking: user can still append from #/roadmap
      }
    }
    const suffix = addedMilestones > 0 ? ` (+${addedMilestones} roadmap milestones)` : '';
    showToast(`Personalized track active: ${CAREER_TRACK_META[result.primaryTrack].title}${suffix}`);
  };

  const showToast = React.useCallback((message: string) => {
    setToastMessage(message);
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
      toastTimerRef.current = null;
    }, 4000);
  }, []);

  React.useEffect(() => () => {
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
  }, []);

  const refreshApplications = React.useCallback(async () => {
    setLoading(true);
    try {
      const [list, signals] = await Promise.all([
        repository.listApplications(),
        repository.listPreferenceSignals(),
      ]);
      setApplications(list);
      setPreferenceSignals(signals);
      setErrorMessage(null);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Could not load saved jobs.');
    } finally {
      setLoading(false);
    }
  }, [repository]);

  React.useEffect(() => { void refreshApplications(); }, [refreshApplications]);

  React.useEffect(() => {
    if (!isBoardActivity && !route.startsWith('#/perfil')) return;
    void repository.listPreferenceSignals().then(setPreferenceSignals).catch(() => undefined);
  }, [isBoardActivity, route, repository]);

  React.useEffect(() => {
    const onHashChange = () => {
      setRedirectNotice(null);
      setLockedNotice(null);
      setRouteState(readRoute());
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  React.useEffect(() => {
    const alias = aliasRedirectForRoute(route);
    if (!alias) return;
    replaceRoute(alias.to);
    setRouteState({ route: alias.to, entry: false });
    setRedirectNotice(alias.notice);
  }, [route]);

  React.useEffect(() => {
    if (onboarding.journey.unlocks.applications) setLockedNotice(null);
  }, [onboarding.journey.unlocks.applications]);

  const navigateToDetail = useJobDetailNavigation();
  const navigateToBoard = () => { window.location.hash = BOARD_ROUTE; };
  const navigateToAnalysis = (job: JobApplication) => {
    setAnalysisFocusToken((token) => token + 1);
    navigateToDetail(job.id);
  };
  const compareDocuments = () => {
    setAnalysisJobId('');
    window.location.hash = GRADER_ROUTE;
  };

  const actions = useApplicationActions({
    repository,
    profileRepository,
    activeRouteId,
    setApplications,
    setPreferenceSignals,
    setErrorMessage,
    setDeleteTarget,
    setQuery,
    syncOnboarding: onboarding.syncOnboarding,
    navigateToBoard,
    navigateToDefault: () => { window.location.hash = onboarding.journey.defaultRoute; },
  });

  const rememberModalTrigger = () => {
    modalTrigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  };

  const openCreateModal = (initialStatus: JobStatus = 'Para avaliar') => {
    rememberModalTrigger();
    setModalMode('create');
    setEditingJob(null);
    setModalInitialStatus(initialStatus);
    setModalOpen(true);
  };

  const openCaptureModal = () => {
    rememberModalTrigger();
    setModalMode('capture');
    setEditingJob(null);
    setModalInitialStatus('Para avaliar');
    setModalOpen(true);
  };

  const openEditModal = (job: JobApplication) => {
    rememberModalTrigger();
    setModalMode('edit');
    setEditingJob(job);
    setModalInitialStatus(job.status);
    setModalOpen(true);
  };

  const handleSaveJob = async (payload: CreateJobInput) => {
    if (modalMode === 'edit' && editingJob) {
      const updated = await repository.updateApplication(editingJob.id, payload);
      setApplications((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      showToast(`Job updated: ${updated.role} at ${updated.company}`);
      return;
    }
    const created = await repository.createApplication(payload);
    setApplications((prev) => [created, ...prev]);
    showToast(`Job saved to board: ${created.role} at ${created.company}`);
  };

  const handleRateExcitement = async (id: string, rating: ExcitementRating | null) => {
    const updated = await repository.updateApplication(id, { excitementRating: rating });
    setApplications((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
  };

  const handleSavePlaybook = async (id: string, hrScreenPlaybook: HrScreenPlaybook) => {
    const updated = await repository.updateApplication(id, { hrScreenPlaybook });
    setApplications((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
  };

  const handleSavePreparedDraft = async (id: string, preparedDraft: PreparationDraft) => {
    const updated = await repository.updateApplication(id, { preparedDraft });
    setApplications((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
  };

  const handleSummarizeJob = async (id: string) => {
    const target = applications.find((item) => item.id === id);
    if (!target) throw new Error('Job not found.');
    const jobSummary = summarizeJobDescriptionDeterministic(target);
    const updated = await repository.updateApplication(id, { jobSummary });
    setApplications((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
    showToast('Summary saved.');
  };

  const handleSaveHiringContact = async (id: string, hiringContact: HiringContact) => {
    const updated = await repository.updateApplication(id, { hiringContact });
    setApplications((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
    showToast(hiringContact.sentAt ? 'Outreach marked as sent.' : 'Hiring contact saved.');
  };

  const activeJob = React.useMemo(
    () => (activeRouteId ? applications.find((item) => item.id === activeRouteId) ?? null : null),
    [activeRouteId, applications],
  );
  const effectiveNavRoute = onboarding.lockedRouteReason ? '#/perfil' : navHrefForRoute(route);
  const canAnalyze = Boolean(evaluationRepository && onboarding.journey.unlocks.grader);

  return (
    <div className="ci-shell flex flex-col gap-5">
      <BoardHeader
        mode={repository.mode}
        showCreateAction={onboarding.journey.unlocks.applications}
        defaultHref={onboarding.journey.defaultRoute}
        resetting={actions.resetting}
        resetFeedback={actions.resetFeedback}
        onCreateNew={() => openCreateModal('Para avaliar')}
        onResetDemo={() => void actions.handleResetDemo()}
      />

      <CareerNavigation
        route={effectiveNavRoute}
        hasProfile={Boolean(profileRepository)}
        unlocks={onboarding.journey.unlocks}
        lockReasons={onboarding.journey.lockReasons}
        onLockedActivation={setLockedNotice}
      />

      {errorMessage && <Banner variant="danger" onDismiss={() => setErrorMessage(null)}>{errorMessage}</Banner>}
      {(onboarding.lockedRouteReason ?? lockedNotice) && (
        <Banner variant="warning" dismissible={false}>{onboarding.lockedRouteReason ?? lockedNotice}</Banner>
      )}
      {redirectNotice && <p role="status" className="text-sm text-muted-foreground">{redirectNotice}</p>}

      {route.split('?')[0] === SOURCES_ROUTE ? (
        <JobSources mode={repository.mode} profile={declaredProfile} onCapture={openCaptureModal} />
      ) : <AppViewSwitch
        route={route}
        entryRoute={entryRoute}
        firstLoad={firstLoad.current}
        activeRouteId={activeRouteId}
        activeJob={activeJob}
        applications={applications}
        preferenceSignals={preferenceSignals}
        declaredProfile={repository.mode === 'personal' ? declaredProfile : { salaryRange: declaredProfile?.salaryRange, salaryPreference: declaredProfile?.salaryPreference }}
        profile={declaredProfile}
        profileState={onboarding.profileState}
        onRateExcitement={handleRateExcitement}
        onSavePlaybook={handleSavePlaybook}
        onSavePreparedDraft={handleSavePreparedDraft}
        onSummarizeJob={handleSummarizeJob}
        onSaveHiringContact={handleSaveHiringContact}
        loading={loading}
        query={query}
        setQuery={setQuery}
        viewMode={viewMode}
        setViewMode={setViewMode}
        openCreateModal={openCreateModal}
        openEditModal={openEditModal}
        navigateToDetail={navigateToDetail}
        navigateToBoard={navigateToBoard}
        moveStatus={actions.handleMoveStatus}
        handlePreparation={actions.handlePreparation}
        onRequestDelete={(job, trigger) => {
          deleteTriggerRef.current = trigger ?? null;
          setDeleteTarget(job);
        }}
        onTriageAccept={(job) => actions.handleTriage(job, 'accept')}
        onTriageReject={(job, reason) => actions.handleTriage(job, 'reject', reason)}
        onUndoPreferenceSignal={actions.handleUndoPreferenceSignal}
        onResetPreferences={actions.handleResetPreferences}
        profileRepository={profileRepository}
        roadmapRepository={roadmapRepository}
        evaluationRepository={evaluationRepository}
        pdfExtractor={pdfExtractor}
        optimizeResume={optimizeResume}
        journey={onboarding.journey}
        lockedReason={onboarding.lockedRouteReason}
        onStateChange={onboarding.syncOnboarding}
        canAnalyze={canAnalyze}
        onAnalyze={navigateToAnalysis}
        onCompareDocuments={compareDocuments}
        analysisJobId={analysisJobId}
        onSelectAnalysisJobId={setAnalysisJobId}
        analysisFocusToken={analysisFocusToken}
        mode={repository.mode}
        onOpenDiagnostic={() => setDiagnosticOpen(true)}
      />}

      <JobModal
        open={modalOpen}
        mode={modalMode}
        initialStatus={modalInitialStatus}
        editingJob={editingJob}
        existingJobs={applications}
        returnFocusTo={modalTrigger.current}
        onOpenChange={setModalOpen}
        onSubmit={handleSaveJob}
      />

      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed right-5 bottom-5 z-[var(--platform-z-toast,120)] w-[min(92vw,26rem)] shadow-xl"
        >
          <Banner
            variant="success"
            dismissible
            onDismiss={() => setToastMessage(null)}
          >
            {toastMessage}
          </Banner>
        </div>
      )}

      <DeleteConfirmModal
        job={deleteTarget}
        deleting={actions.deleting}
        returnFocusTo={deleteTriggerRef.current}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={actions.handleConfirmDelete}
      />

      <DiagnosticOnboardingModal
        open={diagnosticOpen}
        onOpenChange={setDiagnosticOpen}
        initialProfile={readDiagnosticProfile()}
        canPrefillProfile={Boolean(profileRepository)}
        canAppendRoadmap={Boolean(roadmapRepository)}
        onComplete={handleDiagnosticComplete}
      />
    </div>
  );
}
