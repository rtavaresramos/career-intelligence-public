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
  BookOpen,
  CheckCircle2,
  Circle,
  Clock,
  ExternalLink,
  GraduationCap,
  Play,
  Video,
} from 'lucide-react';
import * as React from 'react';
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

function getTrackProgress(store: LearningProgressStore, trackId: string): LearningTrackProgress {
  const entry = store[trackId];
  return entry && typeof entry === 'object' ? entry : {};
}

export function LearningView() {
  const [progress, setProgress] = React.useState<LearningProgressStore>(() => readLearningProgress());
  const [trackId, setTrackId] = React.useState<string>(() => {
    const initial = readLearningProgress();
    return typeof initial.trackId === 'string' ? initial.trackId : LEARNING_TRACKS[0].id;
  });
  const [playing, setPlaying] = React.useState(false);
  const [storageError, setStorageError] = React.useState<string | null>(null);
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

  return (
    <div className="flex flex-col gap-6">
      {storageError && (
        <Banner variant="warning" title="Storage notice">{storageError}</Banner>
      )}

      {/* Track Overview Header */}
      <Card>
        <CardContent className="flex flex-col gap-4 pt-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-primary">
                  <GraduationCap className="size-4" aria-hidden="true" />
                  Learning Track
                </span>
                {LEARNING_TRACKS.length > 1 && (
                  <Select
                    value={track.id}
                    onValueChange={(value) => {
                      setPlaying(false);
                      setTrackId(value);
                    }}
                  >
                    <SelectTrigger aria-label="Select learning track" className="h-8 w-[220px] text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {LEARNING_TRACKS.map((entry) => (
                        <SelectItem key={entry.id} value={entry.id}>
                          {entry.title}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </div>
              <h2 className="text-xl font-semibold tracking-tight text-foreground">{track.title}</h2>
              <p className="text-sm text-muted-foreground">{track.description}</p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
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
            </div>
          </div>

          <div className="h-2 w-full overflow-hidden rounded-full bg-surface">
            <div
              className="h-full rounded-full bg-primary transition-all duration-300"
              style={{ width: `${pct}%` }}
            />
          </div>
        </CardContent>
      </Card>

      {/* Main Player + Track Queue */}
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

          {/* Current Lesson Info & Actions */}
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

              {/* Action bar */}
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

              {/* Companion Materials */}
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

        {/* Right: Curriculum / Queue */}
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
    </div>
  );
}
