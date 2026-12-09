import { Badge, Button, Card, CardContent, CardHeader, CardTitle, Checkbox } from '@personal-platform/ui';
import {
  BrainCircuit,
  Check,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Copy,
  Layers,
  Sparkles,
} from 'lucide-react';
import * as React from 'react';
import {
  DRILL_CATEGORY_LABELS,
  TAKE_HOME_CHECKLIST,
  buildDeepDiveOutline,
  readTakeHomeChecks,
  selectDrillsForJob,
  writeTakeHomeChecks,
  type DrillCategory,
} from '../domain/ai-interview-drill.ts';
import type { Evidence } from '../domain/profile.ts';
import type { JobApplication } from '../domain/types.ts';

export interface InterviewDrillCardProps {
  job: JobApplication;
  evidence?: readonly Evidence[];
  onPracticeWithAi?: (prompt: string) => void;
}

type DrillTab = 'drills' | 'deep-dive' | 'take-home';

const CATEGORIES: readonly ('all' | DrillCategory)[] = [
  'all',
  'theory-rag',
  'system-design',
  'deep-dive',
  'coding-behavioral',
];

export function InterviewDrillCard({
  job,
  evidence = [],
  onPracticeWithAi,
}: InterviewDrillCardProps) {
  const [expanded, setExpanded] = React.useState(job.status === 'Entrevista');
  const [tab, setTab] = React.useState<DrillTab>('drills');
  const [category, setCategory] = React.useState<'all' | DrillCategory>('all');
  const [openAnswers, setOpenAnswers] = React.useState<Record<string, boolean>>({});
  const [checkedTakeHome, setCheckedTakeHome] = React.useState<string[]>(() =>
    readTakeHomeChecks(job.id),
  );
  const [copiedId, setCopiedId] = React.useState<string | null>(null);

  React.useEffect(() => {
    setCheckedTakeHome(readTakeHomeChecks(job.id));
    setExpanded(job.status === 'Entrevista');
  }, [job.id, job.status]);

  const { archetypeLabel, questions } = React.useMemo(() => selectDrillsForJob(job), [job]);
  const filteredQuestions = React.useMemo(
    () => (category === 'all' ? questions : questions.filter((q) => q.category === category)),
    [questions, category],
  );
  const deepDive = React.useMemo(() => buildDeepDiveOutline(job, evidence), [job, evidence]);
  const checkedSet = React.useMemo(() => new Set(checkedTakeHome), [checkedTakeHome]);

  const toggleTakeHome = (id: string) => {
    const next = checkedSet.has(id)
      ? checkedTakeHome.filter((item) => item !== id)
      : [...checkedTakeHome, id];
    setCheckedTakeHome(next);
    writeTakeHomeChecks(job.id, next);
  };

  const copyPrompt = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1600);
    } catch {
      // Ignore clipboard error
    }
  };

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-3">
        <div className="flex flex-wrap items-center gap-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <BrainCircuit className="size-4 text-primary" aria-hidden="true" />
            Technical Interview Drill &amp; Take-Home Prep
          </CardTitle>
          <Badge variant="outline" className="text-[11px]">{archetypeLabel}</Badge>
          {checkedTakeHome.length > 0 && (
            <Badge variant="accent" className="font-mono text-[11px]">
              Take-home {checkedTakeHome.length}/{TAKE_HOME_CHECKLIST.length}
            </Badge>
          )}
        </div>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={() => setExpanded((prev) => !prev)}
          className="h-7 gap-1 px-2 text-xs"
        >
          {expanded ? 'Collapse' : 'Open prep'}
          {expanded ? <ChevronUp className="size-3.5" /> : <ChevronDown className="size-3.5" />}
        </Button>
      </CardHeader>

      {expanded && (
        <CardContent className="flex flex-col gap-4 text-xs">
          {/* Sub-tabs */}
          <div className="flex flex-wrap items-center gap-1.5 border-b border-hairline pb-3" role="tablist">
            <Button
              type="button"
              size="sm"
              role="tab"
              aria-selected={tab === 'drills'}
              variant={tab === 'drills' ? 'glass-accent' : 'ghost'}
              onClick={() => setTab('drills')}
              className="h-7 gap-1.5 px-2.5 text-xs"
            >
              <BrainCircuit className="size-3.5" aria-hidden="true" />
              Technical Drills ({questions.length})
            </Button>
            <Button
              type="button"
              size="sm"
              role="tab"
              aria-selected={tab === 'deep-dive'}
              variant={tab === 'deep-dive' ? 'glass-accent' : 'ghost'}
              onClick={() => setTab('deep-dive')}
              className="h-7 gap-1.5 px-2.5 text-xs"
            >
              <Layers className="size-3.5" aria-hidden="true" />
              5-Min Project Deep-Dive
            </Button>
            <Button
              type="button"
              size="sm"
              role="tab"
              aria-selected={tab === 'take-home'}
              variant={tab === 'take-home' ? 'glass-accent' : 'ghost'}
              onClick={() => setTab('take-home')}
              className="h-7 gap-1.5 px-2.5 text-xs"
            >
              <ClipboardCheck className="size-3.5" aria-hidden="true" />
              Take-Home Checklist ({checkedTakeHome.length}/{TAKE_HOME_CHECKLIST.length})
            </Button>
          </div>

          {tab === 'drills' && (
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap gap-1.5">
                {CATEGORIES.map((cat) => (
                  <Button
                    key={cat}
                    type="button"
                    size="sm"
                    variant={category === cat ? 'glass-accent' : 'outline'}
                    onClick={() => setCategory(cat)}
                    className="h-7 px-2.5 text-[11px]"
                  >
                    {cat === 'all' ? 'All topics' : DRILL_CATEGORY_LABELS[cat]}
                  </Button>
                ))}
              </div>

              <div className="flex flex-col gap-2.5">
                {filteredQuestions.map((item) => {
                  const isOpen = Boolean(openAnswers[item.id]);
                  const mockPrompt = `Act as a strict Senior AI Engineering interviewer at ${job.company} for the ${job.role} role. Ask me this question and evaluate my answer on evaluation rigor, production trade-offs, and cost/latency:\n\n"${item.question}"`;
                  return (
                    <div
                      key={item.id}
                      className="flex flex-col gap-2 rounded-lg border border-hairline bg-surface/60 p-3"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-semibold text-foreground">{item.title}</span>
                            {item.tags.map((tag) => (
                              <Badge key={tag} variant="outline" className="text-[10px] font-normal">
                                {tag}
                              </Badge>
                            ))}
                          </div>
                          <p className="text-muted-foreground">{item.question}</p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() =>
                            setOpenAnswers((prev) => ({ ...prev, [item.id]: !prev[item.id] }))
                          }
                          className="h-7 px-2 text-[11px]"
                        >
                          {isOpen ? 'Hide senior answer guide' : 'Show senior answer guide'}
                        </Button>
                        {onPracticeWithAi ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => onPracticeWithAi(mockPrompt)}
                            className="h-7 gap-1 px-2 text-[11px]"
                          >
                            <Sparkles className="size-3 text-primary" aria-hidden="true" />
                            Practice with Local AI
                          </Button>
                        ) : (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => void copyPrompt(item.id, mockPrompt)}
                            className="h-7 gap-1 px-2 text-[11px]"
                          >
                            {copiedId === item.id ? <Check className="size-3" /> : <Copy className="size-3" />}
                            {copiedId === item.id ? 'Copied prompt' : 'Copy mock prompt'}
                          </Button>
                        )}
                      </div>

                      {isOpen && (
                        <ul className="list-disc space-y-1 rounded-md border border-primary/25 bg-primary/5 py-2 pl-6 pr-3 text-foreground/90">
                          {item.seniorSignals.map((sig, idx) => (
                            <li key={idx}>{sig}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'deep-dive' && (
            <div className="flex flex-col gap-2.5 rounded-lg border border-hairline bg-surface/60 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-primary">
                    5-Minute Deep-Dive Script
                  </p>
                  <h3 className="text-sm font-semibold text-foreground">{deepDive.projectTitle}</h3>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    void copyPrompt(
                      'deep-dive',
                      `${deepDive.projectTitle}\n\n${deepDive.bullets.join('\n')}`,
                    )
                  }
                  className="h-7 gap-1 px-2 text-xs"
                >
                  {copiedId === 'deep-dive' ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                  {copiedId === 'deep-dive' ? 'Copied' : 'Copy outline'}
                </Button>
              </div>
              <ul className="space-y-1.5 text-muted-foreground">
                {deepDive.bullets.map((line, idx) => (
                  <li key={idx} className="leading-relaxed">{line}</li>
                ))}
              </ul>
            </div>
          )}

          {tab === 'take-home' && (
            <div className="flex flex-col gap-2">
              <p className="text-muted-foreground">
                Verify these signals before submitting any AI engineering take-home for {job.company}:
              </p>
              <ul className="flex flex-col gap-2">
                {TAKE_HOME_CHECKLIST.map((item) => {
                  const checked = checkedSet.has(item.id);
                  return (
                    <li
                      key={item.id}
                      className={`flex items-start gap-2.5 rounded-lg border p-2.5 transition-colors ${
                        checked
                          ? 'border-primary/35 bg-primary/5'
                          : 'border-hairline bg-surface/60'
                      }`}
                    >
                      <Checkbox
                        id={`th-${job.id}-${item.id}`}
                        checked={checked}
                        onCheckedChange={() => toggleTakeHome(item.id)}
                        className="mt-0.5"
                      />
                      <label
                        htmlFor={`th-${job.id}-${item.id}`}
                        className="flex-1 cursor-pointer space-y-0.5"
                      >
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className={`font-medium ${checked ? 'line-through text-muted-foreground' : 'text-foreground'}`}>
                            {item.label}
                          </span>
                          {item.critical && (
                            <Badge variant="accent" className="text-[10px]">Critical</Badge>
                          )}
                        </div>
                        <p className="text-[11px] text-muted-foreground">{item.why}</p>
                      </label>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </CardContent>
      )}
    </Card>
  );
}
