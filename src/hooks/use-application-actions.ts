import * as React from 'react';
import type { PreparationAction } from '../domain/application-preparation.ts';
import {
  buildPreferenceSignalInput,
  PREFERENCE_REASON_LABELS,
  type PreferenceReason,
  type PreferenceSignal,
} from '../domain/preferences.ts';
import type { ProfileRepository, ProfileState } from '../domain/profile.ts';
import type { JobApplication, JobStatus, StorageRepository } from '../domain/types.ts';

interface UseApplicationActionsOptions {
  repository: StorageRepository;
  profileRepository?: ProfileRepository;
  activeRouteId: string | null;
  setApplications: React.Dispatch<React.SetStateAction<JobApplication[]>>;
  setPreferenceSignals: React.Dispatch<React.SetStateAction<PreferenceSignal[]>>;
  setErrorMessage: React.Dispatch<React.SetStateAction<string | null>>;
  setDeleteTarget: React.Dispatch<React.SetStateAction<JobApplication | null>>;
  setQuery: React.Dispatch<React.SetStateAction<string>>;
  syncOnboarding: (nextProfileState?: ProfileState | null) => void;
  navigateToBoard: () => void;
  navigateToDefault: () => void;
}

export function useApplicationActions({
  repository,
  profileRepository,
  activeRouteId,
  setApplications,
  setPreferenceSignals,
  setErrorMessage,
  setDeleteTarget,
  setQuery,
  syncOnboarding,
  navigateToBoard,
  navigateToDefault,
}: UseApplicationActionsOptions) {
  const triageInProgress = React.useRef(new Set<string>());
  const [deleting, setDeleting] = React.useState(false);
  const [resetting, setResetting] = React.useState(false);
  const [resetFeedback, setResetFeedback] = React.useState<string | null>(null);

  const handlePreparation = async (id: string, action: PreparationAction) => {
    const updated = await repository.updatePreparation(id, action);
    setApplications((previous) => previous.map((item) => (item.id === updated.id ? updated : item)));
  };

  const handleMoveStatus = async (id: string, toStatus: JobStatus) => {
    try {
      const updated = await repository.moveApplicationStatus(id, toStatus);
      setApplications((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      setErrorMessage(null);
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Could not update the job stage.',
      );
    }
  };

  const handleTriage = async (
    job: JobApplication,
    decision: 'accept' | 'reject',
    reason?: PreferenceReason | null,
  ) => {
    if (triageInProgress.current.has(job.id)) return;
    triageInProgress.current.add(job.id);
    try {
      const note = decision === 'accept'
        ? 'Accepted in quick triage.'
        : reason
          ? `Rejeitada na triagem (${PREFERENCE_REASON_LABELS[reason]}).`
          : 'Rejected in quick triage.';
      const updated = await repository.moveApplicationStatus(
        job.id,
        decision === 'accept' ? 'Em preparo' : 'Rejeitada',
        note,
      );
      setApplications((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      setErrorMessage(null);
      try {
        const signal = await repository.recordPreferenceSignal(buildPreferenceSignalInput(job, decision, reason));
        setPreferenceSignals((prev) => [signal, ...prev]);
      } catch {
        setErrorMessage('The job changed stage, but the choice was not saved to preferences.');
      }
    } finally {
      triageInProgress.current.delete(job.id);
    }
  };

  const handleUndoPreferenceSignal = async (id: string) => {
    await repository.removePreferenceSignal(id);
    setPreferenceSignals((prev) => prev.filter((item) => item.id !== id));
  };

  const handleResetPreferences = async () => {
    await repository.resetPreferenceSignals();
    setPreferenceSignals([]);
  };

  const handleConfirmDelete = async (job: JobApplication) => {
    setDeleting(true);
    try {
      await repository.deleteApplication(job.id);
      setApplications((prev) => prev.filter((item) => item.id !== job.id));
      setDeleteTarget(null);
      if (activeRouteId === job.id) navigateToBoard();
      setErrorMessage(null);
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Could not delete the job.',
      );
    } finally {
      setDeleting(false);
    }
  };

  const handleResetDemo = async () => {
    if (!repository.resetDemo) return;
    setResetting(true);
    const started = performance.now();
    try {
      const restored = await repository.resetDemo();
      await profileRepository?.change({ type: 'erase' });
      const elapsedMs = Math.max(1, Math.round(performance.now() - started));
      setApplications(restored);
      setPreferenceSignals([]);
      syncOnboarding(null);
      setQuery('');
      navigateToDefault();
      setErrorMessage(null);
      setResetFeedback(`Synthetic seed restored in ${elapsedMs} ms (${restored.length} jobs).`);
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Could not reset demo data.',
      );
    } finally {
      setResetting(false);
    }
  };

  return {
    deleting,
    resetting,
    resetFeedback,
    handlePreparation,
    handleMoveStatus,
    handleTriage,
    handleUndoPreferenceSignal,
    handleResetPreferences,
    handleConfirmDelete,
    handleResetDemo,
  };
}
