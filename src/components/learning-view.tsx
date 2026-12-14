import {
  Badge,
  Banner,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@personal-platform/ui';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  BookMarked,
  BookOpen,
  CheckCircle2,
  Circle,
  Clock,
  Compass,
  ExternalLink,
  GraduationCap,
  Play,
  Radar,
  Video,
} from 'lucide-react';
import * as React from 'react';
import {
  CAREER_TRACK_META,
  CURATED_FIELD_GUIDE_RESOURCES,
  DEMO_DIAGNOSTIC_PERSONAS,
  SKILL_TIER_META,
  evaluateSkillRadar,
  readCompletedResourceIds,
  readDiagnosticProfile,
  recommendCareerTrack,
  writeCompletedResourceIds,
  writeDiagnosticProfile,
  type DiagnosticProfile,
  type ReadingCategory,
  type SkillTier,
} from '../domain/ai-field-guide.ts';
import type { ApplicationMode } from '../domain/types.ts';
import {
  LEARNING_TRACKS,
  flattenTrackLessons,
  formatLessonDuration,
  formatTotalHours,
  getLessonMaterials,
  readLearningProgress,
  writeLearningProgress,
  type FlattenedLesson,
  type LearningProgressStore,
  type LearningTrackProgress,
} from '../domain/learning-tracks.ts';
import type { Profile } from '../domain/profile.ts';

type LearningSubTab = 'playlist' | 'radar' | 'reading';

export interface LearningViewProps {
  profile?: Partial<Profile> | null;
  mode?: ApplicationMode;
  onOpenDiagnostic?: () => void;
}

function getTrackProgress(store: LearningProgressStore, trackId: string): LearningTrackProgress {
  const entry = store[trackId];
  return entry && typeof entry === 'object' ? entry : {};
}

const READING_FILTERS: readonly { id: 'all' | 'for-track' | ReadingCategory; label: string }[] = [
  { id: 'all', label: 'All resources' },
  { id: 'for-track', label: 'For my track' },
  { id: 'architecture', label: 'Production case studies' },
  { id: 'interviews', label: 'Interview & transition guides' },
  { id: 'books-courses', label: 'Books & courses' },
];

const SKILL_TIERS: readonly SkillTier[] = ['must-have', 'high-value', 'differentiator'];

export function LearningView({ profile, mode = 'personal', onOpenDiagnostic }: LearningViewProps) {
  const [subTab, setSubTab] = React.useState<LearningSubTab>('playlist');
  const [progress, setProgress] = React.useState<LearningProgressStore>(() => readLearningProgress());
  const [diagnostic, setDiagnostic] = React.useState<DiagnosticProfile | null>(() => readDiagnosticProfile());
  const [trackId, setTrackId] = React.useState<string>(() => {
    const initial = readLearningProgress();
    if (typeof initial.trackId === 'string') return initial.trackId;
    const savedDiag = readDiagnosticProfile();
    if (savedDiag?.primaryTrack) return savedDiag.primaryTrack;
    return LEARNING_TRACKS[0].id;
  });

  React.useEffect(() => {
    const onUpdated = (event: Event) => {
      const detail = (event as CustomEvent<DiagnosticProfile>).detail ?? readDiagnosticProfile();
      if (!detail) return;
      setDiagnostic(detail);
      setPlaying(false);
      setTrackId(detail.primaryTrack);
      setProgress((prev) => {
        const next = { ...prev, trackId: detail.primaryTrack };
        writeLearningProgress(next);
        return next;
      });
    };
    window.addEventListener('ci:diagnostic-updated', onUpdated);
    return () => window.removeEventListener('ci:diagnostic-updated', onUpdated);
  }, []);
  const [playing, setPlaying] = React.useState(false);
  const [storageError, setStorageError] = React.useState<string | null>(null);
  const [readingFilter, setReadingFilter] = React.useState<'all' | 'for-track' | ReadingCategory>('all');
  const [readIds, setReadIds] = React.useState<string[]>(() => readCompletedResourceIds());
  const playerRef = React.useRef<HTMLDivElement>(null);

  const track = LEARNING_TRACKS.find((entry) => entry.id === trackId) ?? LEARNING_TRACKS[0];
  const lessons = React.useMemo(() => flattenTrackLessons(track), [track]);
  const savedTrack = getTrackProgress(progress, track.id);
  const currentLesson = lessons.find((entry) => entry.id === savedTrack.selected) ?? lessons[0];
  const completedSet = React.useMemo(
    () => new Set(savedTrack.completed ?? []),
    [savedTrack.completed],
  );
  const completedCount = lessons.filter((entry) => completedSet.has(entry.id)).length;
  const pct = lessons.length > 0 ? Math.round((completedCount / lessons.length) * 100) : 0;
  const position = currentLesson.index;
  const isComplete = completedSet.has(currentLesson.id);
  const materials = getLessonMaterials(currentLesson);

  const videoSeconds = lessons.reduce((sum, l) => sum + (l.video ? l.durationSeconds : 0), 0);
  const courseSeconds = lessons.reduce((sum, l) => sum + (l.video ? 0 : l.durationSeconds), 0);

  const evaluatedSkills = React.useMemo(
    () => evaluateSkillRadar(profile, diagnostic),
    [profile, diagnostic],
  );
  const coveredSkillCount = evaluatedSkills.filter((s) => s.presentInProfile).length;
  const readSet = React.useMemo(() => new Set(readIds), [readIds]);
  const activeTrackId = diagnostic?.primaryTrack ?? track.careerTrackId;
  const filteredResources = React.useMemo(() => {
    if (readingFilter === 'all') return CURATED_FIELD_GUIDE_RESOURCES;
    if (readingFilter === 'for-track') {
      if (!activeTrackId) return CURATED_FIELD_GUIDE_RESOURCES;
      return CURATED_FIELD_GUIDE_RESOURCES.filter(
        (item) => !item.tracks || item.tracks.includes(activeTrackId),
      );
    }
    return CURATED_FIELD_GUIDE_RESOURCES.filter((item) => item.category === readingFilter);
  }, [readingFilter, activeTrackId]);

  const persist = (next: LearningProgressStore) => {
    setProgress(next);
    const ok = writeLearningProgress(next);
    setStorageError(ok ? null : 'Could not save progress to browser storage.');
  };

  const selectLesson = (lesson: FlattenedLesson, autoScroll = false) => {
    setPlaying(false);
    const currentTrack = getTrackProgress(progress, track.id);
    persist({
      ...progress,
      trackId: track.id,
      [track.id]: {
        ...currentTrack,
        selected: lesson.id,
      },
    });
    if (autoScroll && playerRef.current) {
      playerRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  };

  const toggleLessonComplete = (lessonId: string) => {
    const currentTrack = getTrackProgress(progress, track.id);
    const existing = new Set(currentTrack.completed ?? []);
    if (existing.has(lessonId)) {
      existing.delete(lessonId);
    } else {
      existing.add(lessonId);
    }
    persist({
      ...progress,
      trackId: track.id,
      [track.id]: {
        ...currentTrack,
        completed: Array.from(existing),
      },
    });
  };

  const toggleResourceRead = (id: string) => {
    const next = readSet.has(id) ? readIds.filter((item) => item !== id) : [...readIds, id];
    setReadIds(next);
    writeCompletedResourceIds(next);
  };

  return (
    <div className="flex flex-col gap-6">
      {storageError && (
        <Banner variant="warning" title="Storage notice">{storageError}</Banner>
      )}

      {/* Hub Header + Sub-tabs */}
      <Card>
        <CardContent className="flex flex-col gap-4 pt-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-primary">
                  <GraduationCap className="size-4" aria-hidden="true" />
                  Learning Hub
                </span>
                {subTab === 'playlist' && LEARNING_TRACKS.length > 1 && (
                  <Select
                    value={track.id}
                    onValueChange={(value) => {
                      setPlaying(false);
                      setTrackId(value);
                      persist({ ...progress, trackId: value });
                    }}
                  >
                    <SelectTrigger aria-label="Select learning track" className="h-8 w-[290px] text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {LEARNING_TRACKS.map((entry) => (
                        <SelectItem key={entry.id} value={entry.id}>
                          {entry.careerTrackId && diagnostic?.primaryTrack === entry.careerTrackId
                            ? `${entry.title} ★`
                            : entry.title}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
                {diagnostic && diagnostic.primaryTrack === track.careerTrackId && (
                  <Badge variant="accent" className="text-[11px]">
                    Recommended for you
                  </Badge>
                )}
                {onOpenDiagnostic && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={onOpenDiagnostic}
                    className="h-8 gap-1.5 px-2.5 text-xs"
                  >
                    <Compass className="size-3.5 text-primary" aria-hidden="true" />
                    {diagnostic ? 'Retake diagnostic' : 'Personalize track'}
                  </Button>
                )}
              </div>
              <h2 className="text-xl font-semibold tracking-tight text-foreground">
                {subTab === 'playlist'
                  ? track.title
                  : subTab === 'radar'
                    ? 'AI Engineering Skill Priority Radar'
                    : 'Case Studies & Field Guide Reading Queue'}
              </h2>
              <p className="text-sm text-muted-foreground">
                {subTab === 'playlist'
                  ? track.description
                  : subTab === 'radar'
                    ? 'Cross-references your saved Profile against 2026 AI-First market demand (9,760 JDs).'
                    : 'Curated production case studies, official interview guides, and eval references.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {subTab === 'playlist' && (
                <>
                  <Badge variant="accent" className="text-xs">
                    {completedCount} / {lessons.length} completed ({pct}%)
                  </Badge>
                  <Badge variant="outline" className="gap-1 text-xs">
                    <Video className="size-3" aria-hidden="true" />
                    {formatTotalHours(videoSeconds)} video
                  </Badge>
                  {courseSeconds > 0 && (
                    <Badge variant="outline" className="gap-1 text-xs">
                      <BookOpen className="size-3" aria-hidden="true" />
                      {formatTotalHours(courseSeconds)} courses
                    </Badge>
                  )}
                </>
              )}
              {subTab === 'radar' && (
                <Badge variant="accent" className="text-xs">
                  {coveredSkillCount} / {evaluatedSkills.length} signals in profile
                </Badge>
              )}
              {subTab === 'reading' && (
                <Badge variant="accent" className="text-xs">
                  {readIds.length} / {CURATED_FIELD_GUIDE_RESOURCES.length} read
                </Badge>
              )}
            </div>
          </div>

          {subTab === 'playlist' && (
            <div className="h-2 w-full overflow-hidden rounded-full bg-surface">
              <div
                className="h-full rounded-full bg-primary transition-all duration-300"
                style={{ width: `${pct}%` }}
              />
            </div>
          )}

          {/* Diagnostic recommendation summary or Demo Persona switcher */}
          {(diagnostic || mode === 'demo') && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-hairline bg-surface/50 px-3 py-2 text-xs">
              {diagnostic ? (
                <div className="flex flex-wrap items-center gap-2 text-muted-foreground">
                  <Compass className="size-3.5 shrink-0 text-primary" aria-hidden="true" />
                  <span>
                    <strong className="text-foreground">{CAREER_TRACK_META[diagnostic.primaryTrack].title}:</strong>{' '}
                    {diagnostic.reason}
                  </span>
                </div>
              ) : (
                <span className="text-muted-foreground">Try a Demo transition persona to preview tailored tracks:</span>
              )}
              {mode === 'demo' && (
                <div className="flex flex-wrap items-center gap-1">
                  {DEMO_DIAGNOSTIC_PERSONAS.map((persona) => {
                    const active = diagnostic?.background === persona.input.background;
                    return (
                      <Button
                        key={persona.id}
                        type="button"
                        size="sm"
                        variant={active ? 'glass-accent' : 'outline'}
                        onClick={() => writeDiagnosticProfile(recommendCareerTrack(persona.input))}
                        className="h-6 px-2 text-[11px]"
                      >
                        {persona.label}
                      </Button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Internal navigation pills */}
          <div className="flex flex-wrap items-center gap-1.5 border-t border-hairline pt-3" role="tablist">
            <Button
              type="button"
              size="sm"
              role="tab"
              aria-selected={subTab === 'playlist'}
              variant={subTab === 'playlist' ? 'glass-accent' : 'ghost'}
              onClick={() => setSubTab('playlist')}
              className="gap-1.5 text-xs"
            >
              <Play className="size-3.5" aria-hidden="true" />
              Playlists &amp; Player
            </Button>
            <Button
              type="button"
              size="sm"
              role="tab"
              aria-selected={subTab === 'radar'}
              variant={subTab === 'radar' ? 'glass-accent' : 'ghost'}
              onClick={() => setSubTab('radar')}
              className="gap-1.5 text-xs"
            >
              <Radar className="size-3.5" aria-hidden="true" />
              Skill Priority Radar
              <span className="font-mono text-[11px] opacity-80">
                ({coveredSkillCount}/{evaluatedSkills.length})
              </span>
            </Button>
            <Button
              type="button"
              size="sm"
              role="tab"
              aria-selected={subTab === 'reading'}
              variant={subTab === 'reading' ? 'glass-accent' : 'ghost'}
              onClick={() => setSubTab('reading')}
              className="gap-1.5 text-xs"
            >
              <BookMarked className="size-3.5" aria-hidden="true" />
              Case Studies &amp; Reading
              <span className="font-mono text-[11px] opacity-80">
                ({readIds.length}/{CURATED_FIELD_GUIDE_RESOURCES.length})
              </span>
            </Button>
          </div>
        </CardContent>
      </Card>

      {subTab === 'playlist' && (
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_370px]">
          {/* Left: Player + Lesson Details */}
          <div className="flex min-w-0 flex-col gap-4">
            <div
              ref={playerRef}
              className="relative aspect-video w-full overflow-hidden rounded-xl border border-hairline bg-surface-elevated shadow-sm"
            >
              {playing && currentLesson.video ? (
                <iframe
                  key={currentLesson.id}
                  src={`https://www.youtube-nocookie.com/embed/${currentLesson.id}?autoplay=1`}
                  title={currentLesson.title}
                  className="h-full w-full border-0"
                  allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                  allowFullScreen
                />
              ) : (
                <div className="relative flex h-full w-full flex-col justify-between bg-[radial-gradient(circle_at_top_right,rgba(16,185,129,0.16),transparent_52%),radial-gradient(circle_at_bottom_left,rgba(56,189,248,0.12),transparent_50%)] p-5 sm:p-7">
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant="secondary" className="gap-1.5 text-xs">
                      {currentLesson.video ? (
                        <Play className="size-3 fill-current" aria-hidden="true" />
                      ) : (
                        <BookOpen className="size-3" aria-hidden="true" />
                      )}
                      {currentLesson.video ? 'YouTube video' : 'External course'}
                    </Badge>
                    <Badge variant="outline" className="font-mono text-xs">
                      {String(position + 1).padStart(2, '0')} / {String(lessons.length).padStart(2, '0')}
                    </Badge>
                  </div>

                  <div className="flex flex-col items-center justify-center gap-3 text-center">
                    {currentLesson.video ? (
                      <Button
                        type="button"
                        size="lg"
                        variant="glass-accent"
                        onClick={() => setPlaying(true)}
                        aria-label={`Play ${currentLesson.title}`}
                        className="h-14 gap-2.5 rounded-full px-7 text-base shadow-lg"
                      >
                        <Play className="size-5 fill-current" aria-hidden="true" />
                        Play lesson
                      </Button>
                    ) : (
                      <a
                        href={currentLesson.url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex h-12 items-center gap-2 rounded-full border border-primary/40 bg-primary/15 px-6 text-sm font-medium text-foreground transition-colors hover:bg-primary/25"
                      >
                        Open external course
                        <ArrowUpRight className="size-4" aria-hidden="true" />
                      </a>
                    )}
                    <p className="max-w-md text-xs text-muted-foreground">
                      {currentLesson.video
                        ? 'Plays directly here via privacy-enhanced YouTube embed.'
                        : 'Opens the official course platform in a new tab.'}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                    <span className="truncate font-medium text-foreground/90">{currentLesson.title}</span>
                    <span className="inline-flex shrink-0 items-center gap-1 font-mono">
                      <Clock className="size-3.5" aria-hidden="true" />
                      {formatLessonDuration(currentLesson.durationSeconds)}
                    </span>
                  </div>
                </div>
              )}
            </div>

            <Card>
              <CardHeader className="pb-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="outline" className="text-xs">{currentLesson.module}</Badge>
                    <Badge variant="secondary" className="gap-1 font-mono text-xs">
                      <Clock className="size-3" aria-hidden="true" />
                      {formatLessonDuration(currentLesson.durationSeconds)}
                    </Badge>
                    {isComplete && (
                      <Badge variant="accent" className="gap-1 text-xs">
                        <CheckCircle2 className="size-3" aria-hidden="true" />
                        Completed
                      </Badge>
                    )}
                  </div>
                  {currentLesson.author && (
                    <span className="text-xs text-muted-foreground">by {currentLesson.author}</span>
                  )}
                </div>
                <CardTitle className="pt-1 text-lg">{currentLesson.title}</CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col gap-4">
                <p className="text-sm leading-relaxed text-muted-foreground">{currentLesson.description}</p>

                <div className="flex flex-wrap items-center justify-between gap-2 border-y border-hairline py-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant={isComplete ? 'glass-accent' : 'outline'}
                      onClick={() => toggleLessonComplete(currentLesson.id)}
                    >
                      {isComplete ? (
                        <CheckCircle2 className="size-4 text-primary" aria-hidden="true" />
                      ) : (
                        <Circle className="size-4" aria-hidden="true" />
                      )}
                      {isComplete ? 'Completed' : 'Mark as complete'}
                    </Button>
                    <a
                      href={currentLesson.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex h-8 items-center gap-1.5 rounded-md border border-hairline bg-surface px-3 text-xs font-medium text-foreground transition-colors hover:bg-surface-elevated"
                    >
                      {currentLesson.video ? 'Watch on YouTube' : 'Open course'}
                      <ArrowUpRight className="size-3.5" aria-hidden="true" />
                    </a>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={position <= 0}
                      onClick={() => selectLesson(lessons[position - 1])}
                    >
                      <ArrowLeft className="size-3.5" aria-hidden="true" />
                      Previous
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={position >= lessons.length - 1}
                      onClick={() => selectLesson(lessons[position + 1])}
                    >
                      Next
                      <ArrowRight className="size-3.5" aria-hidden="true" />
                    </Button>
                  </div>
                </div>

                {materials.length > 0 && (
                  <div className="flex flex-col gap-2">
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      Companion materials &amp; links ({materials.length})
                    </h3>
                    <ul className="grid gap-2 sm:grid-cols-2">
                      {materials.map((item) => (
                        <li key={item.url}>
                          <a
                            href={item.url}
                            target="_blank"
                            rel="noreferrer"
                            className="flex items-center justify-between gap-2 rounded-lg border border-hairline bg-surface px-3 py-2 text-xs text-foreground transition-colors hover:border-primary/40 hover:bg-surface-elevated"
                          >
                            <span className="truncate font-medium">{item.label}</span>
                            <ExternalLink className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                          </a>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Right: Track Queue */}
          <Card className="lg:max-h-[calc(100vh-140px)] lg:overflow-y-auto">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="text-sm font-semibold">Track content</CardTitle>
                <span className="text-xs text-muted-foreground">
                  {completedCount}/{lessons.length} done
                </span>
              </div>
            </CardHeader>
            <CardContent className="flex flex-col gap-5">
              {track.modules.map((module) => {
                const moduleDone = module.lessons.filter((l) => completedSet.has(l.id)).length;
                return (
                  <section key={module.title} className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between gap-2 px-1">
                      <h3 className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                        {module.title}
                      </h3>
                      <span className="font-mono text-[11px] text-muted-foreground">
                        {moduleDone}/{module.lessons.length}
                      </span>
                    </div>
                    <ul className="flex flex-col gap-1">
                      {module.lessons.map((lesson) => {
                        const flat = lessons.find((entry) => entry.id === lesson.id)!;
                        const isActive = currentLesson.id === lesson.id;
                        const done = completedSet.has(lesson.id);
                        return (
                          <li key={lesson.id} className="flex items-stretch gap-1">
                            <button
                              type="button"
                              onClick={() => selectLesson(flat, true)}
                              aria-current={isActive ? 'true' : undefined}
                              className={`flex min-w-0 flex-1 items-start gap-2.5 rounded-lg border px-2.5 py-2 text-left transition-colors ${
                                isActive
                                  ? 'border-primary/50 bg-primary/10 text-foreground'
                                  : 'border-transparent bg-surface/60 text-muted-foreground hover:border-hairline hover:bg-surface hover:text-foreground'
                              }`}
                            >
                              <span className="mt-0.5 shrink-0">
                                {done ? (
                                  <CheckCircle2 className="size-4 text-primary" aria-hidden="true" />
                                ) : isActive ? (
                                  <Play className="size-4 fill-primary text-primary" aria-hidden="true" />
                                ) : lesson.video ? (
                                  <Video className="size-4 text-muted-foreground/70" aria-hidden="true" />
                                ) : (
                                  <BookOpen className="size-4 text-muted-foreground/70" aria-hidden="true" />
                                )}
                              </span>
                              <span className="min-w-0 flex-1">
                                <span className={`block truncate text-xs font-medium ${isActive ? 'text-foreground' : ''}`}>
                                  {lesson.title}
                                </span>
                                <span className="mt-0.5 flex items-center gap-2 text-[11px] text-muted-foreground">
                                  {lesson.author && <span className="truncate">{lesson.author}</span>}
                                  <span className="shrink-0 font-mono">{formatLessonDuration(lesson.durationSeconds)}</span>
                                </span>
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={() => toggleLessonComplete(lesson.id)}
                              aria-label={done ? `Unmark ${lesson.title}` : `Mark ${lesson.title} complete`}
                              title={done ? 'Completed (click to undo)' : 'Mark complete'}
                              className="flex shrink-0 items-center justify-center rounded-lg px-1.5 text-muted-foreground/70 transition-colors hover:bg-surface hover:text-primary"
                            >
                              {done ? (
                                <CheckCircle2 className="size-3.5 text-primary" aria-hidden="true" />
                              ) : (
                                <Circle className="size-3.5" aria-hidden="true" />
                              )}
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                );
              })}
            </CardContent>
          </Card>
        </div>
      )}

      {subTab === 'radar' && (
        <div className="flex flex-col gap-4">
          {diagnostic && (
            <div className="rounded-xl border border-primary/30 bg-primary/5 px-4 py-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-foreground">
                  Track focus: {CAREER_TRACK_META[diagnostic.primaryTrack].title}
                </span>
                <Badge variant="accent" className="text-[11px]">
                  Est. {CAREER_TRACK_META[diagnostic.primaryTrack].timeline}
                </Badge>
              </div>
              <p className="mt-1 text-muted-foreground">
                <strong className="text-foreground">Top gap to close:</strong>{' '}
                {CAREER_TRACK_META[diagnostic.primaryTrack].primaryGap}
              </p>
            </div>
          )}
          <div className="grid gap-4 lg:grid-cols-3">
          {SKILL_TIERS.map((tier) => {
            const tierSkills = evaluatedSkills.filter((s) => s.tier === tier);
            const matched = tierSkills.filter((s) => s.presentInProfile).length;
            const meta = SKILL_TIER_META[tier];
            return (
              <Card key={tier} className="flex flex-col">
                <CardHeader className="pb-3">
                  <div className="flex items-center justify-between gap-2">
                    <CardTitle className="text-sm font-semibold">{meta.label}</CardTitle>
                    <Badge variant={matched === tierSkills.length ? 'accent' : 'outline'} className="font-mono text-xs">
                      {matched}/{tierSkills.length}
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">{meta.description}</p>
                </CardHeader>
                <CardContent className="flex flex-col gap-2.5">
                  {tierSkills.map((skill) => (
                    <div
                      key={skill.id}
                      className={`rounded-lg border p-3 ${
                        skill.presentInProfile
                          ? 'border-primary/35 bg-primary/5'
                          : 'border-hairline bg-surface/60'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-foreground">{skill.label}</span>
                        <Badge variant={skill.presentInProfile ? 'accent' : 'secondary'} className="text-[11px]">
                          {skill.presentInProfile ? 'In profile' : 'Priority gap'}
                        </Badge>
                      </div>
                      <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
                        {skill.marketNote}
                      </p>
                    </div>
                  ))}
                </CardContent>
              </Card>
            );
          })}
          </div>
        </div>
      )}

      {subTab === 'reading' && (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-1.5">
            {READING_FILTERS.map((filter) => (
              <Button
                key={filter.id}
                type="button"
                size="sm"
                variant={readingFilter === filter.id ? 'glass-accent' : 'outline'}
                onClick={() => setReadingFilter(filter.id)}
                className="text-xs"
              >
                {filter.label}
              </Button>
            ))}
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            {filteredResources.map((item) => {
              const isRead = readSet.has(item.id);
              return (
                <Card key={item.id} className={isRead ? 'opacity-80' : ''}>
                  <CardContent className="flex flex-col justify-between gap-3 pt-4">
                    <div className="space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-[11px] font-medium text-primary">{item.source}</span>
                        <div className="flex flex-wrap gap-1">
                          {activeTrackId && item.tracks?.includes(activeTrackId) && (
                            <Badge variant="accent" className="text-[10px]">
                              Your track
                            </Badge>
                          )}
                          {item.tags.map((tag) => (
                            <Badge key={tag} variant="outline" className="text-[10px] font-normal">
                              {tag}
                            </Badge>
                          ))}
                        </div>
                      </div>
                      <h3 className="text-sm font-semibold text-foreground">{item.title}</h3>
                      <p className="text-xs leading-relaxed text-muted-foreground">{item.summary}</p>
                    </div>

                    <div className="flex items-center justify-between gap-2 border-t border-hairline pt-2.5">
                      <Button
                        type="button"
                        size="sm"
                        variant={isRead ? 'glass-accent' : 'ghost'}
                        onClick={() => toggleResourceRead(item.id)}
                        className="h-7 gap-1.5 px-2 text-xs"
                      >
                        {isRead ? (
                          <CheckCircle2 className="size-3.5 text-primary" aria-hidden="true" />
                        ) : (
                          <Circle className="size-3.5" aria-hidden="true" />
                        )}
                        {isRead ? 'Read' : 'Mark read'}
                      </Button>
                      <a
                        href={item.url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-medium text-foreground hover:text-primary"
                      >
                        Open resource
                        <ExternalLink className="size-3.5" aria-hidden="true" />
                      </a>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
