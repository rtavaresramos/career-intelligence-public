import * as React from 'react';
import {
  Badge,
  Banner,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Checkbox,
  cn,
  FilterPills,
  Input,
  ProgressBar,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@personal-platform/ui';
import { Minus, Plus, RotateCcw, Sparkles, Trash2 } from 'lucide-react';
import {
  appendAiTransitionMilestones,
  createDefaultRoadmapState,
  missingAiTransitionMilestones,
  ROADMAP_PHASES,
  WEEKLY_TARGETS,
  type RoadmapPhaseId,
  type RoadmapRepository,
  type RoadmapState,
  type RoadmapTag,
  type RoadmapTask,
  type RoadmapWeeklyCounters,
} from '../domain/roadmap.ts';
import type { JobApplication } from '../domain/types.ts';

export interface RoadmapViewProps {
  repository?: RoadmapRepository;
  applications?: JobApplication[];
}

type StatusFilter = 'all' | 'pending' | 'done';

const TAG_VARIANT: Record<RoadmapTag, 'accent' | 'secondary' | 'outline' | 'glass'> = {
  Portfolio: 'accent',
  GitHub: 'accent',
  LinkedIn: 'secondary',
  'CV & Profile': 'secondary',
  'Interview Prep': 'glass',
  Outreach: 'accent',
  Admin: 'outline',
  'Parallel +1': 'outline',
};

const TAG_OPTIONS: RoadmapTag[] = [
  'Portfolio',
  'GitHub',
  'LinkedIn',
  'CV & Profile',
  'Interview Prep',
  'Outreach',
  'Admin',
  'Parallel +1',
];

const COUNTER_ROWS: ReadonlyArray<{
  key: keyof RoadmapWeeklyCounters;
  label: string;
  target: number;
}> = [
  { key: 'outreachSent', label: 'Direct outreach (recruiters / EMs)', target: WEEKLY_TARGETS.outreachSent },
  { key: 'linkedinPosts', label: 'LinkedIn posts', target: WEEKLY_TARGETS.linkedinPosts },
  { key: 'noAiCodingSessions', label: 'No-AI coding sessions', target: WEEKLY_TARGETS.noAiCodingSessions },
  { key: 'mockInterviews', label: 'English mock interviews', target: WEEKLY_TARGETS.mockInterviews },
];

function countAppsLast7Days(applications: JobApplication[]): { added: number; interviews: number } {
  const cutoff = Date.now() - 7 * 24 * 60 * 60 * 1000;
  let added = 0;
  let interviews = 0;
  for (const app of applications) {
    const ts = Date.parse(app.appliedAt ?? app.createdAt);
    if (!Number.isNaN(ts) && ts >= cutoff) added += 1;
    if (app.status === 'Entrevista' || app.status === 'Oferta') interviews += 1;
  }
  return { added, interviews };
}

export function RoadmapView({ repository, applications = [] }: RoadmapViewProps) {
  const [state, setState] = React.useState<RoadmapState>(createDefaultRoadmapState);
  const [loading, setLoading] = React.useState(Boolean(repository));
  const [loaded, setLoaded] = React.useState(!repository);
  const [saving, setSaving] = React.useState(false);
  const writing = React.useRef(false);
  const canEdit = loaded && !loading && !saving;
  const [error, setError] = React.useState<string | null>(null);
  const [addedNotice, setAddedNotice] = React.useState<string | null>(null);
  const [phaseFilter, setPhaseFilter] = React.useState<string>('all');
  const [statusFilter, setStatusFilter] = React.useState<StatusFilter>('all');
  const [drafts, setDrafts] = React.useState<Record<RoadmapPhaseId, { title: string; tag: RoadmapTag }>>({
    'phase-1': { title: '', tag: 'Portfolio' },
    'phase-2': { title: '', tag: 'Outreach' },
    'phase-3': { title: '', tag: 'Outreach' },
  });

  React.useEffect(() => {
    if (!repository) return;
    let active = true;
    setLoading(true);
    setLoaded(false);
    void repository
      .read()
      .then((loaded) => {
        if (!active) return;
        setState(loaded);
        setLoaded(true);
        setError(null);
      })
      .catch(() => {
        if (!active) return;
        setError('Could not load the saved roadmap. Reopen this page to try again.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [repository]);

  const writeRoadmap = async (write: () => Promise<RoadmapState>) => {
    if (!canEdit || writing.current) return false;
    writing.current = true;
    setSaving(true);
    setError(null);
    setAddedNotice(null);
    try {
      setState(await write());
      return true;
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not save roadmap changes.');
      return false;
    } finally {
      writing.current = false;
      setSaving(false);
    }
  };

  const commit = (updater: (prev: RoadmapState) => RoadmapState) =>
    writeRoadmap(async () => {
      const next = updater(state);
      return repository ? repository.save(next, state.updatedAt) : next;
    });

  const toggleTask = (taskId: string) => {
    commit((prev) => ({
      ...prev,
      tasks: prev.tasks.map((task) =>
        task.id === taskId
          ? {
              ...task,
              done: !task.done,
              completedAt: !task.done ? new Date().toISOString() : null,
            }
          : task,
      ),
    }));
  };

  const addTask = async (phaseId: RoadmapPhaseId) => {
    const draft = drafts[phaseId];
    const title = draft.title.trim();
    if (!title) return;
    const newTask: RoadmapTask = {
      id: `custom-${crypto.randomUUID()}`,
      phaseId,
      group: 'Custom Tasks',
      title,
      tag: draft.tag,
      done: false,
      custom: true,
    };
    if (await commit((prev) => ({ ...prev, tasks: [...prev.tasks, newTask] }))) {
      setDrafts((prev) => prev[phaseId].title === draft.title
        ? { ...prev, [phaseId]: { ...prev[phaseId], title: '' } }
        : prev);
    }
  };

  const removeTask = (taskId: string) => {
    commit((prev) => ({
      ...prev,
      tasks: prev.tasks.filter((task) => task.id !== taskId),
    }));
  };

  const stepCounter = (key: keyof RoadmapWeeklyCounters, delta: number) => {
    commit((prev) => ({
      ...prev,
      weeklyCounters: {
        ...prev.weeklyCounters,
        [key]: Math.max(0, (prev.weeklyCounters[key] ?? 0) + delta),
      },
    }));
  };

  const resetWeeklyCounters = () => {
    commit((prev) => ({
      ...prev,
      weeklyCounters: {
        outreachSent: 0,
        linkedinPosts: 0,
        noAiCodingSessions: 0,
        mockInterviews: 0,
      },
    }));
  };

  const totalTasks = state.tasks.length;
  const completedTasks = state.tasks.filter((task) => task.done).length;
  const overallPercent = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;
  const liveApps = React.useMemo(() => countAppsLast7Days(applications), [applications]);

  const missingAiMilestones = missingAiTransitionMilestones(state.tasks);
  const addAiTransitionMilestones = () => writeRoadmap(async () => {
    const result = repository
      ? await repository.appendAiTransitionMilestones()
      : appendAiTransitionMilestones(state);
    setAddedNotice(result.addedCount === 0
      ? 'The AI transition milestones are already on your roadmap.'
      : `Added ${result.addedCount} AI transition ${result.addedCount === 1 ? 'milestone' : 'milestones'}.`);
    return result.state;
  });

  const visiblePhases = ROADMAP_PHASES.filter(
    (phase) => phaseFilter === 'all' || phase.id === phaseFilter,
  );

  return (
    <main
      id="main-content"
      tabIndex={-1}
      aria-labelledby="roadmap-title"
      className="flex w-full min-w-0 flex-col gap-5 rounded-2xl border border-hairline bg-surface-subtle/60 p-4 outline-none sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 id="roadmap-title" className="text-2xl font-semibold leading-tight">
              Roadmap &amp; Checklist
            </h1>
            <Badge variant="accent">Product Engineer · Frontend &amp; AI-Native</Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            Daily job-search execution plan · Mid-level to Senior · Berlin / Remote Germany (English-first)
          </p>
        </div>
        {loaded && missingAiMilestones.length > 0 && (
          <Button
            type="button"
            variant="glass"
            size="sm"
            onClick={addAiTransitionMilestones}
            disabled={!canEdit}
            title="Appends optional AI Engineering transition milestones without changing or removing your existing tasks"
            className="gap-1.5"
          >
            <Sparkles className="size-3.5 text-primary" aria-hidden="true" />
            Add AI transition milestones (+{missingAiMilestones.length})
          </Button>
        )}
      </div>

      {addedNotice && (
        <Banner variant="success" onDismiss={() => setAddedNotice(null)}>
          {addedNotice}
        </Banner>
      )}
      {loading && (
        <Banner variant="info" dismissible={false}>
          Loading roadmap progress…
        </Banner>
      )}
      {error && (
        <Banner variant="warning" onDismiss={() => setError(null)}>
          {error}
        </Banner>
      )}

      {/* Top Summary Grid */}
      <section className="grid grid-cols-1 gap-3 lg:grid-cols-3" aria-label="Strategy summary">
        <Card radius="md" className="min-w-0">
          <CardHeader className="gap-1.5 pb-3">
            <CardTitle className="text-base">Overall progress</CardTitle>
            <CardDescription>
              {completedTasks} of {totalTasks} milestones completed
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <ProgressBar
              value={overallPercent}
              variant="success"
              size="md"
              showLabel
              label="Full roadmap"
            />
            <div className="flex flex-wrap gap-2">
              {ROADMAP_PHASES.map((phase) => {
                const phaseTasks = state.tasks.filter((task) => task.phaseId === phase.id);
                const phaseDone = phaseTasks.filter((task) => task.done).length;
                return (
                  <Badge key={phase.id} variant="secondary" size="sm">
                    {phase.shortLabel}: {phaseDone}/{phaseTasks.length}
                  </Badge>
                );
              })}
            </div>
          </CardContent>
        </Card>

        <Card radius="md" className="min-w-0">
          <CardHeader className="gap-1.5 pb-3">
            <CardTitle className="text-base">Positioning &amp; Guardrails</CardTitle>
            <CardDescription>Core strategic decisions for this cycle</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-2 text-xs text-muted-foreground">
            <div className="flex items-center justify-between gap-2 border-b border-hairline/60 pb-1.5">
              <span>Narrative</span>
              <span className="font-medium text-foreground">Product Engineer (FE &amp; AI)</span>
            </div>
            <div className="flex items-center justify-between gap-2 border-b border-hairline/60 pb-1.5">
              <span>Seniority</span>
              <span className="font-medium text-foreground">Mid-level → Senior</span>
            </div>
            <div className="flex items-center justify-between gap-2 border-b border-hairline/60 pb-1.5">
              <span>Target market</span>
              <span className="font-medium text-foreground">Berlin / Remote DE (EN)</span>
            </div>
            <div className="flex items-center justify-between gap-2 border-b border-hairline/60 pb-1.5">
              <span>Dec showcase</span>
              <span className="font-medium text-foreground">3 public apps + 1 parallel (≤25%)</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span>Runway</span>
              <span className="font-medium text-foreground">ALG I starting Jan 1, 2027</span>
            </div>
          </CardContent>
        </Card>

        <Card radius="md" className="min-w-0">
          <CardHeader className="flex-row items-start justify-between gap-2 pb-3">
            <div className="grid gap-1">
              <CardTitle className="text-base">Weekly KPIs</CardTitle>
              <CardDescription>
                Jobs (7d): <strong className="text-foreground">{liveApps.added}</strong>/{WEEKLY_TARGETS.applications} · Active interviews: <strong className="text-foreground">{liveApps.interviews}</strong>
              </CardDescription>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={resetWeeklyCounters}
              disabled={!canEdit}
              title="Reset weekly counters"
            >
              <RotateCcw className="size-3.5" aria-hidden="true" />
              Reset
            </Button>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            {COUNTER_ROWS.map(({ key, label, target }) => {
              const value = state.weeklyCounters[key] ?? 0;
              const reached = value >= target;
              return (
                <div
                  key={key}
                  className="flex items-center justify-between gap-2 rounded-xl border border-hairline/60 px-2.5 py-1.5"
                >
                  <span className="truncate text-xs text-foreground">{label}</span>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-6"
                      aria-label={`Decrease ${label}`}
                      onClick={() => stepCounter(key, -1)}
                      disabled={!canEdit || value === 0}
                    >
                      <Minus className="size-3" aria-hidden="true" />
                    </Button>
                    <span
                      className={cn(
                        'min-w-[3rem] text-center font-mono text-xs font-semibold tabular-nums',
                        reached ? 'text-primary' : 'text-foreground',
                      )}
                    >
                      {value}/{target}
                    </span>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-6"
                      aria-label={`Increase ${label}`}
                      onClick={() => stepCounter(key, 1)}
                      disabled={!canEdit}
                    >
                      <Plus className="size-3" aria-hidden="true" />
                    </Button>
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      </section>

      {/* Filters */}
      <section className="flex flex-wrap items-center justify-between gap-3" aria-label="Checklist filters">
        <FilterPills
          label="Filter by phase"
          value={phaseFilter}
          onValueChange={setPhaseFilter}
          options={[
            { value: 'all', label: 'All phases' },
            ...ROADMAP_PHASES.map((phase) => ({ value: phase.id, label: phase.shortLabel })),
          ]}
        />
        <FilterPills
          label="Filter by status"
          value={statusFilter}
          onValueChange={(value) => setStatusFilter(value as StatusFilter)}
          options={[
            { value: 'all', label: `All (${totalTasks})` },
            { value: 'pending', label: `Pending (${totalTasks - completedTasks})` },
            { value: 'done', label: `Done (${completedTasks})` },
          ]}
        />
      </section>

      {/* Phases & Checklists */}
      <div className="flex flex-col gap-4">
        {visiblePhases.map((phase) => {
          const allPhaseTasks = state.tasks.filter((task) => task.phaseId === phase.id);
          const donePhaseCount = allPhaseTasks.filter((task) => task.done).length;
          const phasePercent =
            allPhaseTasks.length > 0 ? Math.round((donePhaseCount / allPhaseTasks.length) * 100) : 0;

          const filteredTasks = allPhaseTasks.filter((task) => {
            if (statusFilter === 'pending') return !task.done;
            if (statusFilter === 'done') return task.done;
            return true;
          });

          const groups = new Map<string, RoadmapTask[]>();
          for (const task of filteredTasks) {
            const list = groups.get(task.group) ?? [];
            list.push(task);
            groups.set(task.group, list);
          }

          const draft = drafts[phase.id];

          return (
            <Card key={phase.id} radius="md" className="min-w-0">
              <CardHeader className="gap-3 pb-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="grid gap-1">
                    <CardTitle className="text-lg">{phase.label}</CardTitle>
                    <CardDescription className="text-pretty">{phase.objective}</CardDescription>
                  </div>
                  <Badge variant="secondary" size="md">
                    {phase.period}
                  </Badge>
                </div>
                <ProgressBar
                  value={phasePercent}
                  variant={phasePercent === 100 ? 'success' : 'accent'}
                  size="sm"
                  showLabel
                  label={`${donePhaseCount} of ${allPhaseTasks.length} completed`}
                />
              </CardHeader>

              <CardContent className="flex flex-col gap-5">
                {groups.size === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    No tasks match this filter in this phase.
                  </p>
                ) : (
                  Array.from(groups.entries()).map(([groupName, items]) => (
                    <div key={groupName} className="flex flex-col gap-2">
                      <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        {groupName}
                      </h3>
                      <ul className="flex flex-col gap-2">
                        {items.map((task) => {
                          const inputId = `roadmap-task-${task.id}`;
                          return (
                            <li
                              key={task.id}
                              className={cn(
                                'flex items-start justify-between gap-3 rounded-xl border border-hairline/60 px-3 py-2.5 transition-colors',
                                task.done ? 'bg-surface-subtle/40 opacity-75' : 'bg-background/40',
                              )}
                            >
                              <div className="flex min-w-0 items-start gap-3">
                                <Checkbox
                                  id={inputId}
                                  checked={task.done}
                                  disabled={!canEdit}
                                  onCheckedChange={() => toggleTask(task.id)}
                                  className="mt-0.5"
                                />
                                <label
                                  htmlFor={inputId}
                                  className={cn(
                                    'cursor-pointer text-sm leading-snug text-foreground select-none [overflow-wrap:anywhere]',
                                    task.done && 'line-through text-muted-foreground',
                                  )}
                                >
                                  {task.title}
                                </label>
                              </div>
                              <div className="flex shrink-0 items-center gap-1.5">
                                <Badge variant={TAG_VARIANT[task.tag]} size="sm">
                                  {task.tag}
                                </Badge>
                                {task.custom && (
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="size-6 text-muted-foreground hover:text-destructive"
                                    aria-label={`Remove task ${task.title}`}
                                    onClick={() => removeTask(task.id)}
                                    disabled={!canEdit}
                                  >
                                    <Trash2 className="size-3.5" aria-hidden="true" />
                                  </Button>
                                )}
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  ))
                )}

                {/* Inline Add Custom Task */}
                <form
                  className="flex flex-wrap items-center gap-2 border-t border-hairline/60 pt-3"
                  onSubmit={(event) => {
                    event.preventDefault();
                    addTask(phase.id);
                  }}
                >
                  <Input
                    value={draft.title}
                    onChange={(event) =>
                      setDrafts((prev) => ({
                        ...prev,
                        [phase.id]: { ...prev[phase.id], title: event.target.value },
                      }))
                    }
                    placeholder="Add a new task to this phase…"
                    aria-label={`Add a new task in ${phase.shortLabel}`}
                    className="min-w-[220px] flex-1"
                  />
                  <Select
                    value={draft.tag}
                    onValueChange={(value) =>
                      setDrafts((prev) => ({
                        ...prev,
                        [phase.id]: { ...prev[phase.id], tag: value as RoadmapTag },
                      }))
                    }
                  >
                    <SelectTrigger
                      aria-label={`Task category in ${phase.shortLabel}`}
                      className="h-9 w-[150px] text-xs"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {TAG_OPTIONS.map((tag) => (
                        <SelectItem key={tag} value={tag}>
                          {tag}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Button type="submit" size="sm" variant="outline" disabled={!canEdit || !draft.title.trim()}>
                    <Plus className="size-3.5" aria-hidden="true" />
                    Add
                  </Button>
                </form>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </main>
  );
}
