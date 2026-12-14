import { Badge, Button, Checkbox, FormField, FormLabel, Input, MultiStepModal } from '@personal-platform/ui';
import { Check, Compass, Sparkles } from 'lucide-react';
import * as React from 'react';
import {
  CAREER_TRACK_META,
  recommendCareerTrack,
  setDiagnosticDismissed,
  writeDiagnosticProfile,
  type AiExperienceTier,
  type BackgroundTrackDiscipline,
  type DiagnosticProfile,
  type SearchPhase,
} from '../domain/ai-field-guide.ts';

export interface DiagnosticOnboardingModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialProfile?: DiagnosticProfile | null;
  canPrefillProfile?: boolean;
  canAppendRoadmap?: boolean;
  onComplete?: (
    result: DiagnosticProfile,
    options: { prefillEmptyProfile: boolean; appendRoadmapMilestones: boolean },
  ) => Promise<void> | void;
}

const BACKGROUNDS: readonly { id: BackgroundTrackDiscipline; label: string; hint: string }[] = [
  { id: 'frontend', label: 'Frontend Engineer', hint: 'React, Vue, Angular, UI/UX, design systems' },
  { id: 'fullstack', label: 'Full-Stack Engineer', hint: 'TypeScript/React + Node/API end-to-end' },
  { id: 'backend', label: 'Backend Engineer', hint: 'APIs, distributed systems, microservices, SQL' },
  { id: 'data-engineering', label: 'Data Engineer', hint: 'ETL pipelines, Spark, dbt, warehouses, search' },
  { id: 'data-science', label: 'Data Scientist', hint: 'Python, Pandas, statistics, experimentation' },
  { id: 'ml-engineering', label: 'ML Engineer', hint: 'PyTorch, model training, inference, MLOps' },
  { id: 'other', label: 'Other Tech / Product', hint: 'QA, DevOps, Mobile, Solutions, or adjacent tech role' },
];

const TOOL_OPTIONS = [
  'TypeScript / React',
  'Node.js / Express',
  'Python / FastAPI',
  'PostgreSQL / Redis',
  'Docker / Cloud / K8s',
  'CI/CD & Automated Tests',
  'ETL / Airflow / dbt',
  'Vector DBs / Embeddings',
] as const;

const METHODOLOGY_OPTIONS = [
  'Product Discovery',
  'Design Systems & UX',
  'API & System Architecture',
  'Evaluation & Testing',
  'MLOps / Observability',
] as const;

const AI_EXPERIENCE_OPTIONS: readonly { id: AiExperienceTier; label: string; detail: string }[] = [
  { id: 'none', label: 'Starting fresh', detail: 'Curious or just tried prompting; no AI code in production yet' },
  { id: 'api-demos', label: 'Built prototypes / API apps', detail: 'Used OpenAI/Anthropic/Ollama APIs, chat, or basic RAG' },
  { id: 'production-ai', label: 'Shipping AI workflows', detail: 'Built RAG, agents, tool calling, or automated evals in real apps' },
];

const SEARCH_PHASES: readonly { id: SearchPhase; label: string; detail: string }[] = [
  { id: 'exploring', label: 'Exploring & Upskilling', detail: 'Focus on structured learning track & skill gaps' },
  { id: 'portfolio', label: 'Building Portfolio', detail: 'Focus on end-to-end AI project (evals + deploy + README)' },
  { id: 'applying', label: 'Actively Applying', detail: 'Focus on CV/Cover Letter tailoring, Evals signal & outreach' },
  { id: 'interviewing', label: 'Interviewing', detail: 'Focus on technical drills, deep-dives & take-home checks' },
];

export function DiagnosticOnboardingModal({
  open,
  onOpenChange,
  initialProfile,
  canPrefillProfile = false,
  canAppendRoadmap = false,
  onComplete,
}: DiagnosticOnboardingModalProps) {
  const [step, setStep] = React.useState(1);
  const [background, setBackground] = React.useState<BackgroundTrackDiscipline>(
    initialProfile?.background ?? 'fullstack',
  );
  const [coreTools, setCoreTools] = React.useState<string[]>(
    initialProfile?.coreTools?.length ? initialProfile.coreTools : ['TypeScript / React', 'Node.js / Express'],
  );
  const [methodologies, setMethodologies] = React.useState<string[]>(
    initialProfile?.methodologies?.length ? initialProfile.methodologies : ['Product Discovery', 'Evaluation & Testing'],
  );
  const [aiExperience, setAiExperience] = React.useState<AiExperienceTier>(
    initialProfile?.aiExperience ?? 'api-demos',
  );
  const [targetRole, setTargetRole] = React.useState(
    initialProfile?.targetRole ?? 'AI Product Engineer',
  );
  const [searchPhase, setSearchPhase] = React.useState<SearchPhase>(
    initialProfile?.searchPhase ?? 'applying',
  );
  const [prefillEmptyProfile, setPrefillEmptyProfile] = React.useState(canPrefillProfile);
  const [appendRoadmapMilestones, setAppendRoadmapMilestones] = React.useState(false);
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    setStep(1);
    if (initialProfile) {
      setBackground(initialProfile.background);
      setCoreTools(initialProfile.coreTools);
      setMethodologies(initialProfile.methodologies);
      setAiExperience(initialProfile.aiExperience);
      setTargetRole(initialProfile.targetRole);
      setSearchPhase(initialProfile.searchPhase);
    }
  }, [open, initialProfile]);

  const recommendation = React.useMemo(
    () =>
      recommendCareerTrack({
        background,
        aiExperience,
        coreTools,
        methodologies,
        targetRole,
        searchPhase,
      }),
    [background, aiExperience, coreTools, methodologies, targetRole, searchPhase],
  );

  const recommendedMeta = CAREER_TRACK_META[recommendation.primaryTrack];

  const toggleItem = (list: string[], setter: (next: string[]) => void, value: string) => {
    setter(list.includes(value) ? list.filter((x) => x !== value) : [...list, value]);
  };

  const handleClose = (nextOpen: boolean) => {
    if (!nextOpen && !saving) {
      setDiagnosticDismissed();
    }
    onOpenChange(nextOpen);
  };

  const handleSubmit = async () => {
    if (step < 4) {
      setStep((cur) => cur + 1);
      return;
    }
    setSaving(true);
    try {
      writeDiagnosticProfile(recommendation);
      await onComplete?.(recommendation, { prefillEmptyProfile, appendRoadmapMilestones });
      onOpenChange(false);
    } finally {
      setSaving(false);
    }
  };

  const titles = [
    'Welcome — Your Engineering Background',
    'Your Stack, Tools & AI Experience',
    'Target Role & Current Search Stage',
    'Your Personalized AI Transition Track',
  ];
  const descriptions = [
    'Tell us where you are transitioning from so Career Intelligence tailors your track, playlists, and job signals.',
    'Select the tools and practices you already ship with (100% deterministic — no AI API key required).',
    'Share your target role and current stage so we highlight the right workflows first.',
    'Review your deterministic recommendation. You can explore every other track anytime in Learning.',
  ];

  return (
    <MultiStepModal
      open={open}
      onOpenChange={handleClose}
      title={titles[step - 1]}
      description={descriptions[step - 1]}
      step={step}
      totalSteps={4}
      stepKey={`diag-step-${step}`}
      onBack={step > 1 ? () => setStep((cur) => cur - 1) : undefined}
      primaryLabel={step < 4 ? 'Continue' : saving ? 'Applying…' : 'Apply personalized track'}
      primaryType="button"
      onPrimary={() => void handleSubmit()}
      busy={saving}
      className="max-w-2xl"
    >
      {step === 1 && (
        <div className="grid gap-2.5 sm:grid-cols-2">
          {BACKGROUNDS.map((item) => {
            const active = background === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setBackground(item.id)}
                className={`flex flex-col gap-1 rounded-xl border p-3.5 text-left transition-colors ${
                  active
                    ? 'border-primary/60 bg-primary/10 text-foreground'
                    : 'border-hairline bg-surface/60 text-muted-foreground hover:border-foreground/30 hover:text-foreground'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-foreground">{item.label}</span>
                  {active && <Check className="size-4 text-primary" aria-hidden="true" />}
                </div>
                <span className="text-xs leading-relaxed text-muted-foreground">{item.hint}</span>
              </button>
            );
          })}
        </div>
      )}

      {step === 2 && (
        <div className="flex flex-col gap-4">
          <div className="space-y-2">
            <FormLabel>Core tools &amp; stack</FormLabel>
            <div className="flex flex-wrap gap-1.5">
              {TOOL_OPTIONS.map((tool) => {
                const selected = coreTools.includes(tool);
                return (
                  <Button
                    key={tool}
                    type="button"
                    size="sm"
                    variant={selected ? 'glass-accent' : 'outline'}
                    onClick={() => toggleItem(coreTools, setCoreTools, tool)}
                    className="h-7 text-xs"
                  >
                    {tool}
                  </Button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <FormLabel>Methodologies &amp; practices</FormLabel>
            <div className="flex flex-wrap gap-1.5">
              {METHODOLOGY_OPTIONS.map((method) => {
                const selected = methodologies.includes(method);
                return (
                  <Button
                    key={method}
                    type="button"
                    size="sm"
                    variant={selected ? 'glass-accent' : 'outline'}
                    onClick={() => toggleItem(methodologies, setMethodologies, method)}
                    className="h-7 text-xs"
                  >
                    {method}
                  </Button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <FormLabel>Current AI engineering experience</FormLabel>
            <div className="grid gap-2">
              {AI_EXPERIENCE_OPTIONS.map((opt) => {
                const active = aiExperience === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setAiExperience(opt.id)}
                    className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
                      active
                        ? 'border-primary/60 bg-primary/10 text-foreground'
                        : 'border-hairline bg-surface/60 text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    <div>
                      <span className="font-semibold text-foreground">{opt.label}</span>
                      <span className="block text-[11px] text-muted-foreground">{opt.detail}</span>
                    </div>
                    {active && <Check className="size-4 shrink-0 text-primary" aria-hidden="true" />}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="flex flex-col gap-4">
          <FormField id="diag-target-role">
            <FormLabel>Target AI role</FormLabel>
            <Input
              id="diag-target-role"
              value={targetRole}
              onChange={(event) => setTargetRole(event.target.value)}
              placeholder="e.g. Senior AI Product Engineer"
            />
          </FormField>

          <div className="space-y-2">
            <FormLabel>Where are you in your search right now?</FormLabel>
            <div className="grid gap-2 sm:grid-cols-2">
              {SEARCH_PHASES.map((phase) => {
                const active = searchPhase === phase.id;
                return (
                  <button
                    key={phase.id}
                    type="button"
                    onClick={() => setSearchPhase(phase.id)}
                    className={`flex flex-col gap-1 rounded-xl border p-3 text-left transition-colors ${
                      active
                        ? 'border-primary/60 bg-primary/10 text-foreground'
                        : 'border-hairline bg-surface/60 text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-foreground">{phase.label}</span>
                      {active && <Check className="size-3.5 text-primary" aria-hidden="true" />}
                    </div>
                    <span className="text-[11px] text-muted-foreground">{phase.detail}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {step === 4 && (
        <div className="flex flex-col gap-4">
          <div className="rounded-xl border border-primary/40 bg-primary/5 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-primary">
                <Compass className="size-4" aria-hidden="true" />
                Recommended Primary Track
              </span>
              <Badge variant="accent" className="text-xs">{recommendedMeta.timeline}</Badge>
            </div>
            <h3 className="mt-1.5 text-base font-semibold text-foreground">{recommendedMeta.title}</h3>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{recommendation.reason}</p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              <Badge variant="outline" className="text-[11px]">
                Target: {recommendation.targetRole}
              </Badge>
              {recommendation.secondaryTracks.map((sec) => (
                <Badge key={sec} variant="secondary" className="text-[11px] font-normal">
                  Also relevant: {CAREER_TRACK_META[sec].shortTitle}
                </Badge>
              ))}
            </div>
          </div>

          <div className="rounded-lg border border-hairline bg-surface/60 p-3 text-xs">
            <p className="font-semibold text-foreground">Top priority gaps to close:</p>
            <p className="mt-1 text-muted-foreground">{recommendedMeta.primaryGap}</p>
          </div>

          {canPrefillProfile && (
            <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-hairline p-3 text-xs">
              <Checkbox
                checked={prefillEmptyProfile}
                onCheckedChange={(checked) => setPrefillEmptyProfile(Boolean(checked))}
                className="mt-0.5"
              />
              <span className="space-y-0.5">
                <span className="block font-medium text-foreground">
                  Pre-fill empty Profile role &amp; skills fields
                </span>
                <span className="block text-[11px] text-muted-foreground">
                  Only fills blank Profile fields; existing Profile details, applications, and Roadmap tasks are never overwritten.
                </span>
              </span>
            </label>
          )}

          {canAppendRoadmap && (
            <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-hairline p-3 text-xs">
              <Checkbox
                checked={appendRoadmapMilestones}
                onCheckedChange={(checked) => setAppendRoadmapMilestones(Boolean(checked))}
                className="mt-0.5"
              />
              <span className="space-y-0.5">
                <span className="block font-medium text-foreground">
                  Append AI transition milestones to my Roadmap (opt-in)
                </span>
                <span className="block text-[11px] text-muted-foreground">
                  100% additive-only: adds evals, cost/latency README, and AI interview drill tasks without modifying existing tasks.
                </span>
              </span>
            </label>
          )}

          <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
            <Sparkles className="size-3.5 text-primary" aria-hidden="true" />
            All other tracks remain accessible inside the Learning Hub selector.
          </p>
        </div>
      )}
    </MultiStepModal>
  );
}
