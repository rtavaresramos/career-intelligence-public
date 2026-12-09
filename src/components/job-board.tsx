import {
  Badge,
  Button,
  EmptyState,
  KanbanBoard,
  KanbanColumn,
  SearchInput,
  SegmentedControl,
} from '@personal-platform/ui';
import { LayoutGrid, Plus, SlidersHorizontal, Table as TableIcon } from 'lucide-react';
import * as React from 'react';
import { type Profile } from '../domain/profile.ts';
import { isPreparationStatus } from '../domain/application-preparation.ts';
import { boardEntranceFor, CI_TAP, CiStatus, CrossfadeIcon, ViewEnter } from '../motion.ts';
import { type PreferenceReason, type PreferenceSignal } from '../domain/preferences.ts';
import {
  isJobStatus,
  type JobApplication,
  type JobStatus,
} from '../domain/types.ts';
import { type ProfilePreferences } from '../domain/profile-preferences.ts';
import { JobFitPrototypeSlot } from './job-fit-prototype-slot.tsx';
import { JobTable } from './job-table.tsx';
import { useJobBoardData } from '../hooks/use-job-board-data.ts';
import { PreferencesPanel } from './preferences-panel.tsx';
import { STATUS_META, statusLabel } from './status-meta.ts';
import { TriageKanbanCard } from './triage-kanban-card.tsx';
import { TriageRejectModal } from './triage-reject-modal.tsx';
type BoardViewMode = 'kanban' | 'table';
export interface JobBoardProps {
  applications: JobApplication[];
  preferenceSignals: PreferenceSignal[];
  declaredProfile?: ProfilePreferences & Partial<Pick<Profile, 'targetRole' | 'targetRoles'>>;
  loading: boolean;
  query: string;
  setQuery: (query: string) => void;
  viewMode: BoardViewMode;
  setViewMode: (mode: BoardViewMode) => void;
  openCreateModal: (status: JobStatus) => void;
  openEditModal: (job: JobApplication) => void;
  navigateToDetail: (id: string) => void;
  moveStatus: (id: string, status: JobStatus) => Promise<void>;
  onTriageAccept: (job: JobApplication) => Promise<void>;
  onTriageReject: (job: JobApplication, reason: PreferenceReason | null) => Promise<void>;
  onUndoPreferenceSignal: (id: string) => Promise<void>;
  onResetPreferences: () => Promise<void>;
  canAnalyze: boolean;
  onAnalyze: (job: JobApplication) => void;
}

export function JobBoard({
  applications,
  preferenceSignals,
  declaredProfile,
  loading,
  query,
  setQuery,
  viewMode,
  setViewMode,
  openCreateModal,
  openEditModal,
  navigateToDetail,
  moveStatus,
  onTriageAccept,
  onTriageReject,
  onUndoPreferenceSignal,
  onResetPreferences,
  canAnalyze,
  onAnalyze,
}: JobBoardProps) {
  const [rejectTarget, setRejectTarget] = React.useState<JobApplication | null>(null);
  const [rejectSubmitting, setRejectSubmitting] = React.useState(false);
  const preferencesTriggerRef = React.useRef<HTMLButtonElement>(null);
  const rejectTriggerRef = React.useRef<HTMLElement | null>(null);
  const boardWrapRef = React.useRef<HTMLDivElement>(null);
  const scrollRestoredRef = React.useRef(false);

  const findKanbanScroller = React.useCallback((): HTMLElement | null => {
    const root = boardWrapRef.current;
    if (!root) return null;
    const candidates = [root, ...Array.from(root.querySelectorAll<HTMLElement>('*'))];
    return candidates.find((el) => el.scrollWidth > el.clientWidth + 4) ?? null;
  }, []);

  const saveBoardScroll = React.useCallback(() => {
    if (typeof window === 'undefined') return;
    try {
      const scroller = findKanbanScroller();
      window.sessionStorage.setItem(
        'ci_board_scroll_v1',
        JSON.stringify({ x: scroller?.scrollLeft ?? 0, y: window.scrollY }),
      );
    } catch {
      // Ignore storage restrictions
    }
  }, [findKanbanScroller]);

  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    const onScroll = () => saveBoardScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      saveBoardScroll();
      window.removeEventListener('scroll', onScroll);
    };
  }, [saveBoardScroll]);

  React.useEffect(() => {
    if (loading || scrollRestoredRef.current || typeof window === 'undefined') return;
    scrollRestoredRef.current = true;
    let saved: { x?: number; y?: number } | null = null;
    try {
      const raw = window.sessionStorage.getItem('ci_board_scroll_v1');
      if (raw) saved = JSON.parse(raw);
    } catch {
      return;
    }
    if (!saved) return;
    const targetX = typeof saved.x === 'number' ? saved.x : 0;
    const targetY = typeof saved.y === 'number' ? saved.y : 0;
    const raf = window.requestAnimationFrame(() => {
      if (targetY > 0) window.scrollTo({ top: targetY, behavior: 'instant' as ScrollBehavior });
      const scroller = findKanbanScroller();
      if (scroller && targetX > 0) scroller.scrollLeft = targetX;
    });
    return () => window.cancelAnimationFrame(raf);
  }, [loading, viewMode, findKanbanScroller]);
  const [preferencesOpen, setPreferencesOpen] = React.useState(false);
  const [preferencesBusy, setPreferencesBusy] = React.useState(false);
  const [triageFeedback, setTriageFeedback] = React.useState<string | null>(null);
  const [animateViewMode, setAnimateViewMode] = React.useState(false);
  React.useEffect(() => { if (loading) setAnimateViewMode(false); }, [loading]);
  const { filteredApplications, declaredSalary, rankedQueue, rankedById, applicationsById, kanbanColumns, movableColumns } = useJobBoardData({
    applications,
    preferenceSignals,
    declaredProfile,
    query,
  });

  const handleAccept = async (job: JobApplication) => {
    const trigger = document.activeElement;
    try {
      await onTriageAccept(job);
      setTriageFeedback(`Accepted "${job.role}" and moved it to In preparation. Select Analyze resume on the card to compare documents with the job description.`);
      if (document.activeElement === trigger || document.activeElement === document.body) {
        preferencesTriggerRef.current?.focus();
      }
    } catch {
      setTriageFeedback('Could not save your choice. Try again.');
    }
  };

  const handleRequestReject = (job: JobApplication, trigger?: HTMLElement | null) => {
    rejectTriggerRef.current =
      trigger ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
    setTriageFeedback(null);
    setRejectTarget(job);
  };

  const handleConfirmReject = async (job: JobApplication, reason: PreferenceReason | null) => {
    setRejectSubmitting(true);
    try {
      await onTriageReject(job, reason);
      setRejectTarget(null);
      setTriageFeedback(`Moved "${job.role}" to Rejected.`);
    } catch {
      setTriageFeedback('Could not save your choice. Try again.');
    } finally {
      setRejectSubmitting(false);
    }
  };

  const handleUndoSignal = async (id: string) => {
    setPreferencesBusy(true);
    try {
      await onUndoPreferenceSignal(id);
      setTriageFeedback('Choice removed from preferences.');
    } catch {
      setTriageFeedback('Could not update your preferences. Try again.');
    } finally {
      setPreferencesBusy(false);
    }
  };

  const handleResetAll = async () => {
    setPreferencesBusy(true);
    try {
      await onResetPreferences();
      setTriageFeedback('Learned preferences cleared.');
    } catch {
      setTriageFeedback('Could not update your preferences. Try again.');
    } finally {
      setPreferencesBusy(false);
    }
  };
  return (
    <main id="main-content" tabIndex={-1} aria-label="Applications" className="ci-job-board flex flex-col gap-4 outline-none">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SearchInput
          className="max-w-md"
          aria-label="Search jobs"
          placeholder="Search by company, role, description, or stage"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onClear={() => setQuery('')}
        />
        <div className="flex flex-wrap items-center gap-3">
          <Button ref={preferencesTriggerRef} type="button" variant="glass" className={CI_TAP} onClick={() => setPreferencesOpen(true)}>
            <SlidersHorizontal className="size-4" />
            Preferences
            {preferenceSignals.length > 0 && (
              <Badge variant="secondary" count={preferenceSignals.length} />
            )}
          </Button>
          <Badge variant="secondary" count={filteredApplications.length} showZero />
          <SegmentedControl
            value={viewMode}
            onValueChange={(value) => {
              if (value !== viewMode) setAnimateViewMode(true);
              setViewMode(value as BoardViewMode);
            }}
            listLabel="Application view"
            triggerClassName={CI_TAP}
            options={[
              { value: 'kanban', label: 'Board', icon: <CrossfadeIcon visible={<LayoutGrid className="size-4" />} hidden={<TableIcon className="size-4" />} /> },
              { value: 'table', label: 'Table', icon: <CrossfadeIcon visible={<TableIcon className="size-4" />} hidden={<LayoutGrid className="size-4" />} /> },
            ]}
          />
        </div>
      </div>

      <JobFitPrototypeSlot />
      {triageFeedback && (
        <p role="status" className="text-xs text-muted-foreground">
          {triageFeedback}
        </p>
      )}

      {loading ? (
        <CiStatus label="Loading jobs…" />
      ) : (
        <ViewEnter key={viewMode} className={boardEntranceFor(loading, animateViewMode)}>
          {viewMode === 'kanban' ? (
            filteredApplications.length === 0 ? (
              <EmptyState
                title={query.trim() ? 'No jobs match your search' : 'No saved jobs'}
                description={query.trim()
                  ? 'Try another term or clear your search.'
                  : 'Add a job to get started.'}
                action={query.trim()
                  ? { label: 'Clear search', onClick: () => setQuery('') }
                  : { label: 'Add job', onClick: () => openCreateModal('Para avaliar'), icon: <Plus className="size-4" /> }}
              />
            ) : (
              <div ref={boardWrapRef} onScrollCapture={saveBoardScroll}>
                <KanbanBoard columns={kanbanColumns}>
                {kanbanColumns.map((column) => {
                  const reserved = isPreparationStatus(column.id);
                  return (
                    <KanbanColumn
                      key={column.id}
                      column={column}
                      allColumns={movableColumns}
                      onCardClick={(card) => navigateToDetail(card.id)}
                      onAddCard={reserved ? undefined : (columnId) => {
                        if (isJobStatus(columnId)) openCreateModal(columnId);
                      }}
                      onCardMove={(cardId, _sourceColId, targetColId) => {
                        if (isJobStatus(targetColId) && !isPreparationStatus(targetColId)) {
                          void moveStatus(cardId, targetColId);
                        }
                      }}
                      renderCard={(card, col) => (
                        <TriageKanbanCard
                          key={card.id}
                          card={card}
                          column={col}
                          movableColumns={movableColumns}
                          job={applicationsById.get(card.id)}
                          profile={declaredProfile}
                          onOpenDetail={navigateToDetail}
                          onMoveStatus={moveStatus}
                          onAccept={handleAccept}
                          onRequestReject={handleRequestReject}
                          onAnalyze={canAnalyze ? onAnalyze : undefined}
                        />
                      )}
                      {...(reserved && { onDragOver: undefined, onDrop: undefined })}
                    />
                  );
                })}
                </KanbanBoard>
              </div>
            )
          ) : (
            <JobTable
              applications={[
                ...rankedQueue.map((entry) => entry.application),
                ...filteredApplications.filter((job) => job.status !== 'Para avaliar'),
              ]}
              rankedById={rankedById}
              hasQuery={Boolean(query.trim())}
              onOpenDetail={navigateToDetail}
              onEdit={openEditModal}
              onMoveStatus={moveStatus}
              onAcceptJob={handleAccept}
              onRequestRejectJob={handleRequestReject}
              onClearSearch={() => setQuery('')}
              onCreateNew={() => openCreateModal('Para avaliar')}
            />
          )}
        </ViewEnter>
      )}
      <TriageRejectModal
        job={rejectTarget}
        submitting={rejectSubmitting}
        feedback={triageFeedback}
        returnFocusTo={rejectTriggerRef.current}
        getFallbackFocus={() => preferencesTriggerRef.current}
        onCancel={() => setRejectTarget(null)}
        onConfirm={handleConfirmReject}
      />
      <PreferencesPanel
        open={preferencesOpen}
        signals={preferenceSignals}
        declaredSalary={declaredSalary}
        busy={preferencesBusy}
        statusMessage={triageFeedback}
        onOpenChange={setPreferencesOpen}
        triggerRef={preferencesTriggerRef}
        onUndoSignal={handleUndoSignal}
        onResetAll={handleResetAll}
      />
    </main>
  );
}
