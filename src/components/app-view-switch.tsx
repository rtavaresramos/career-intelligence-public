import * as React from 'react';
import type { PreparationAction } from '../domain/application-preparation.ts';
import {
  GRADER_ROUTE,
  isProfileRoute,
  LEARNING_ROUTE,
  OVERVIEW_ROUTE,
  profileSectionForRoute,
  ROADMAP_ROUTE,
} from '../domain/career-routes.ts';
import type { EvaluationRepository } from '../domain/grader/schema.ts';
import type { ExcitementRating, HrScreenPlaybook } from '../domain/hr-screen-playbook.ts';
import type { HiringContact } from '../domain/hiring-contact.ts';
import type { PreparationDraft } from '../domain/prepared-documents.ts';
import type { OnboardingJourney } from '../domain/onboarding-journey.ts';
import type { PdfExtractorPort } from '../domain/pdf/contract.ts';
import type { PreferenceSignal } from '../domain/preferences.ts';
import type { Profile, ProfileRepository, ProfileState } from '../domain/profile.ts';
import type { RoadmapRepository } from '../domain/roadmap.ts';
import type { JobApplication, JobStatus, ApplicationMode } from '../domain/types.ts';
import { CiStatus, ViewEnter, viewEntranceFor } from '../motion.ts';
import { CurriculumAnalysis } from './curriculum-analysis.tsx';
import { JobBoard, type JobBoardProps } from './job-board.tsx';
import { JobDetail } from './job-detail.tsx';
import { JobPreparation, type JobPreparationProps } from './job-preparation.tsx';
import { LearningView } from './learning-view.tsx';
import { OverviewView } from './overview-view.tsx';
import { ProfileLibrary } from './profile-library.tsx';
import { ProfileTriagePreferencesCard } from './profile-triage-preferences-card.tsx';
import { RoadmapView } from './roadmap-view.tsx';
import { StandaloneGraderView } from './standalone-grader-view.tsx';

interface AppViewSwitchProps {
  route: string;
  entryRoute: string | null;
  firstLoad: boolean;
  activeRouteId: string | null;
  activeJob: JobApplication | null;
  applications: JobApplication[];
  preferenceSignals: PreferenceSignal[];
  declaredProfile: JobBoardProps['declaredProfile'];
  profile?: Profile;
  profileState?: ProfileState | null;
  onRateExcitement?: (id: string, rating: ExcitementRating | null) => Promise<void>;
  onSavePlaybook?: (id: string, playbook: HrScreenPlaybook) => Promise<void>;
  onSavePreparedDraft?: (id: string, draft: PreparationDraft) => Promise<void>;
  onSummarizeJob?: (id: string) => Promise<void>;
  onSaveHiringContact?: (id: string, contact: HiringContact) => Promise<void>;
  loading: boolean;
  query: string;
  setQuery: (query: string) => void;
  viewMode: 'kanban' | 'table';
  setViewMode: (mode: 'kanban' | 'table') => void;
  openCreateModal: (status: JobStatus) => void;
  openEditModal: (job: JobApplication) => void;
  onCompareDocuments: () => void;
  navigateToDetail: (id: string) => void;
  navigateToBoard: () => void;
  moveStatus: JobBoardProps['moveStatus'];
  handlePreparation: (id: string, action: PreparationAction) => Promise<void>;
  onRequestDelete: (job: JobApplication, trigger?: HTMLElement | null) => void;
  onTriageAccept: JobBoardProps['onTriageAccept'];
  onTriageReject: JobBoardProps['onTriageReject'];
  onUndoPreferenceSignal: (id: string) => Promise<void>;
  onResetPreferences: () => Promise<void>;
  profileRepository?: ProfileRepository;
  roadmapRepository?: RoadmapRepository;
  evaluationRepository?: EvaluationRepository;
  pdfExtractor?: PdfExtractorPort;
  optimizeResume?: JobPreparationProps['optimizeResume'];
  journey: OnboardingJourney;
  lockedReason: string | null;
  onStateChange: (state?: ProfileState | null) => void;
  canAnalyze: boolean;
  onAnalyze: (job: JobApplication) => void;
  analysisJobId: string;
  onSelectAnalysisJobId: (id: string) => void;
  analysisFocusToken?: number;
  mode?: ApplicationMode;
  onOpenDiagnostic?: () => void;
}

export function AppViewSwitch({
  route,
  entryRoute,
  firstLoad,
  activeRouteId,
  activeJob,
  applications,
  preferenceSignals,
  declaredProfile,
  profile,
  profileState,
  onRateExcitement,
  onSavePlaybook,
  onSavePreparedDraft,
  onSummarizeJob,
  onSaveHiringContact,
  loading,
  query,
  setQuery,
  viewMode,
  setViewMode,
  openCreateModal,
  openEditModal,
  onCompareDocuments,
  navigateToDetail,
  navigateToBoard,
  moveStatus,
  handlePreparation,
  onRequestDelete,
  onTriageAccept,
  onTriageReject,
  onUndoPreferenceSignal,
  onResetPreferences,
  profileRepository,
  roadmapRepository,
  evaluationRepository,
  pdfExtractor,
  optimizeResume,
  journey,
  lockedReason,
  onStateChange,
  canAnalyze,
  onAnalyze,
  analysisJobId,
  onSelectAnalysisJobId,
  analysisFocusToken,
  mode,
  onOpenDiagnostic,
}: AppViewSwitchProps) {
  const section = profileSectionForRoute(route);
  const showAnalysis = journey.unlocks.grader && Boolean(profileRepository || evaluationRepository);
  const entrance = viewEntranceFor({ route, firstLoad, entryRoute, defaultRoute: journey.defaultRoute });

  let view: React.ReactNode;
  const triageCard = (
    <ProfileTriagePreferencesCard
      signals={preferenceSignals}
      declaredProfile={declaredProfile}
      onUndoSignal={onUndoPreferenceSignal}
      onResetAll={onResetPreferences}
    />
  );

  if (lockedReason && profileRepository) {
    view = (
      <ProfileLibrary
        repository={profileRepository}
        openSection={section}
        pdfExtractor={pdfExtractor}
        journey={journey}
        hasEvaluation={Boolean(evaluationRepository)}
        onCompareDocuments={onCompareDocuments}
        onStateChange={onStateChange}
        triagePreferences={triageCard}
      />
    );
  } else if (section && profileRepository) {
    view = (
      <ProfileLibrary
        key={route}
        repository={profileRepository}
        openSection={section}
        pdfExtractor={pdfExtractor}
        journey={journey}
        hasEvaluation={Boolean(evaluationRepository)}
        onCompareDocuments={onCompareDocuments}
        onStateChange={onStateChange}
        triagePreferences={triageCard}
      />
    );
  } else if (isProfileRoute(route) && profileRepository) {
    view = (
      <ProfileLibrary
        key={route}
        repository={profileRepository}
        pdfExtractor={pdfExtractor}
        journey={journey}
        hasEvaluation={Boolean(evaluationRepository)}
        onCompareDocuments={onCompareDocuments}
        onStateChange={onStateChange}
        triagePreferences={triageCard}
      />
    );
  } else if (route === GRADER_ROUTE && evaluationRepository) {
    view = (
      <StandaloneGraderView
        applications={applications}
        analysisJobId={analysisJobId}
        onSelectJobId={onSelectAnalysisJobId}
        profileRepository={profileRepository}
        evaluationRepository={evaluationRepository}
        pdfExtractor={pdfExtractor}
      />
    );
  } else if (route === ROADMAP_ROUTE) {
    view = (
      <RoadmapView
        repository={roadmapRepository}
        applications={applications}
      />
    );
  } else if (route === LEARNING_ROUTE) {
    view = <LearningView profile={profile} mode={mode} onOpenDiagnostic={onOpenDiagnostic} />;
  } else if (route === OVERVIEW_ROUTE) {
    view = (
      <OverviewView
        applications={applications}
        profileRepository={profileRepository}
        evaluationRepository={evaluationRepository}
        loading={loading}
      />
    );
  } else if (activeRouteId && loading) {
    view = (
      <main id="main-content" tabIndex={-1} aria-label="Loading job" className="outline-none">
        <CiStatus label="Loading job…" />
      </main>
    );
  } else if (activeRouteId) {
    view = (
      <JobDetail
        job={activeJob}
        allApplications={applications}
        profileState={profileState}
        profile={profile}
        onBack={navigateToBoard}
        onEdit={openEditModal}
        onRequestDelete={onRequestDelete}
        onMoveStatus={moveStatus}
        onRateExcitement={onRateExcitement}
        onSavePlaybook={onSavePlaybook}
        onSummarizeJob={onSummarizeJob}
        onSaveHiringContact={onSaveHiringContact}
        onConfirmSubmitted={(id) => handlePreparation(id, 'confirm')}
        analysisFocusToken={analysisFocusToken}
        analysis={activeJob && showAnalysis ? (
          <>
            {evaluationRepository && (
              <CurriculumAnalysis
                key={activeJob.id}
                job={activeJob}
                jobLocked
                profile={profileRepository}
                preferenceProfile={profile}
                evaluations={evaluationRepository}
                pdfExtractor={pdfExtractor}
              />
            )}
            {profileRepository && (
              <JobPreparation
                key={`${activeJob.id}:${activeJob.company}:${activeJob.role}:${activeJob.jobDescription}`}
                job={activeJob}
                profile={profileRepository}
                optimizeResume={optimizeResume}
                onTransition={(action) => handlePreparation(activeJob.id, action)}
                onSaveDraft={onSavePreparedDraft ? (draft) => onSavePreparedDraft(activeJob.id, draft) : undefined}
              />
            )}
          </>
        ) : null}
      />
    );
  } else {
    view = (
      <JobBoard
        applications={applications}
        preferenceSignals={preferenceSignals}
        declaredProfile={declaredProfile}
        loading={loading}
        query={query}
        setQuery={setQuery}
        viewMode={viewMode}
        setViewMode={setViewMode}
        openCreateModal={openCreateModal}
        openEditModal={openEditModal}
        navigateToDetail={navigateToDetail}
        moveStatus={moveStatus}
        onTriageAccept={onTriageAccept}
        onTriageReject={onTriageReject}
        canAnalyze={canAnalyze}
        onAnalyze={onAnalyze}
      />
    );
  }

  return (
    <ViewEnter key={entrance.key} className={entrance.className}>
      {view}
    </ViewEnter>
  );
}
