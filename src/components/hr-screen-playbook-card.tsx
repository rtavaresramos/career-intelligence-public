import { Badge, Button, Card, CardContent, CardHeader, CardTitle, Textarea } from '@personal-platform/ui';
import { Check, Copy, Pencil, RefreshCw, Shuffle, Sparkles } from 'lucide-react';
import * as React from 'react';
import {
  buildClosingQuestions,
  generateHrScreenPlaybook,
  type HrScreenPlaybook,
} from '../domain/hr-screen-playbook.ts';
import type { ProfileState } from '../domain/profile.ts';
import type { JobApplication } from '../domain/types.ts';

export interface HrScreenPlaybookCardProps {
  job: JobApplication;
  profileState?: Pick<ProfileState, 'profile' | 'evidence'>;
  onSavePlaybook: (playbook: HrScreenPlaybook) => Promise<void>;
}

export function HrScreenPlaybookCard({
  job,
  profileState,
  onSavePlaybook,
}: HrScreenPlaybookCardProps) {
  const [editing, setEditing] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [copiedKey, setCopiedKey] = React.useState<string | null>(null);
  const playbook = job.hrScreenPlaybook ?? null;

  const [draft, setDraft] = React.useState<HrScreenPlaybook | null>(playbook);

  React.useEffect(() => {
    setDraft(playbook);
    setEditing(false);
  }, [job.id, playbook]);

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((current) => (current === key ? null : current)), 1800);
    } catch {
      // Clipboard unavailable in non-secure contexts
    }
  };

  const handleGenerate = async () => {
    if (!profileState) return;
    setSaving(true);
    try {
      const next = generateHrScreenPlaybook(job, profileState);
      await onSavePlaybook(next);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveDraft = async () => {
    if (!draft) return;
    setSaving(true);
    try {
      await onSavePlaybook({
        ...draft,
        source: 'manual',
        updatedAt: new Date().toISOString(),
      });
      setEditing(false);
    } finally {
      setSaving(false);
    }
  };

  const handleShuffleQuestions = async () => {
    if (!playbook) return;
    setSaving(true);
    try {
      const nextOffset = (playbook.closingQuestions.variantOffset ?? 0) + 1;
      const nextQuestions = buildClosingQuestions(job, nextOffset);
      await onSavePlaybook({
        ...playbook,
        closingQuestions: nextQuestions,
        updatedAt: new Date().toISOString(),
      });
    } finally {
      setSaving(false);
    }
  };

  if (!playbook) {
    return (
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2 pb-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <Sparkles className="size-4 text-primary" aria-hidden="true" />
            HR Screen Playbook (ARCH · Salary · Questions)
          </CardTitle>
          {profileState && (
            <Button
              type="button"
              size="sm"
              variant="glass-accent"
              disabled={saving}
              onClick={() => void handleGenerate()}
            >
              <Sparkles className="size-3.5" aria-hidden="true" />
              {saving ? 'Generating...' : 'Generate Playbook'}
            </Button>
          )}
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          Generate a job-specific ARCH intro, German salary &amp; notice-period script, and Recruiter vs. Hiring Manager questions grounded in your Knowledge Base.
        </CardContent>
      </Card>
    );
  }

  const active = editing && draft ? draft : playbook;
  const fullArchText = [
    "Thanks for taking the time today! I'll give you a brief intro — if there's anything you'd like to dive deeper into, just let me know.",
    active.arch.ancestry,
    active.arch.role,
    active.arch.conquest,
    active.arch.hook,
  ].join('\n\n');

  return (
    <Card>
      <CardHeader className="flex flex-wrap flex-row items-center justify-between gap-2 pb-3">
        <div className="flex items-center gap-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <Sparkles className="size-4 text-primary" aria-hidden="true" />
            HR Screen Playbook
          </CardTitle>
          <Badge variant="outline" className="text-xs">
            {active.source === 'manual' ? 'Edited' : 'RAG-Matched'}
          </Badge>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => void copyText('arch', fullArchText)}
          >
            {copiedKey === 'arch' ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
            {copiedKey === 'arch' ? 'Copied ARCH' : 'Copy ARCH'}
          </Button>
          {!editing ? (
            <Button type="button" size="sm" variant="ghost" onClick={() => setEditing(true)}>
              <Pencil className="size-3.5" aria-hidden="true" />
              Edit
            </Button>
          ) : (
            <Button
              type="button"
              size="sm"
              variant="glass-accent"
              disabled={saving}
              onClick={() => void handleSaveDraft()}
            >
              {saving ? 'Saving...' : 'Save edits'}
            </Button>
          )}
          {profileState && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={saving}
              onClick={() => void handleGenerate()}
              title="Regenerate from your latest Knowledge Base"
            >
              <RefreshCw className="size-3.5" aria-hidden="true" />
              Regenerate
            </Button>
          )}
        </div>
      </CardHeader>

      <CardContent className="flex flex-col gap-4 text-sm">
        <section className="flex flex-col gap-2">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            ARCH — Tell Me About Yourself (90s)
          </h3>
          {editing && draft ? (
            <div className="grid gap-2">
              {(['ancestry', 'role', 'conquest', 'hook'] as const).map((field) => (
                <label key={field} className="flex flex-col gap-1">
                  <span className="text-xs font-medium capitalize text-muted-foreground">{field}</span>
                  <Textarea
                    rows={2}
                    value={draft.arch[field]}
                    onChange={(event) =>
                      setDraft({
                        ...draft,
                        arch: { ...draft.arch, [field]: event.target.value },
                      })
                    }
                  />
                </label>
              ))}
            </div>
          ) : (
            <dl className="grid gap-2 rounded-md border border-border/60 bg-muted/20 p-3">
              <div>
                <dt className="text-xs font-semibold text-foreground">A — Ancestry</dt>
                <dd className="text-muted-foreground">{active.arch.ancestry}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold text-foreground">R — Role</dt>
                <dd className="text-muted-foreground">{active.arch.role}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold text-foreground">C — Conquest</dt>
                <dd className="text-muted-foreground">{active.arch.conquest}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold text-foreground">H — Hook</dt>
                <dd className="text-muted-foreground">{active.arch.hook}</dd>
              </div>
            </dl>
          )}
        </section>

        {active.matchedEvidence.length > 0 && (
          <section className="flex flex-col gap-1.5">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Retrieved Knowledge Base Proofs ({active.matchedEvidence.length})
            </h3>
            <ul className="flex flex-wrap gap-1.5">
              {active.matchedEvidence.map((item) => (
                <li key={item.id}>
                  <Badge variant="secondary" className="text-xs font-normal">
                    {item.title}
                  </Badge>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="grid gap-3 md:grid-cols-2">
          <div className="flex flex-col gap-1.5 rounded-md border border-border/60 p-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                German Salary Script (+10% Buffer)
              </h3>
              <Badge variant="outline" className="text-[11px]">
                {active.salary.jdMentionsSalary ? 'JD lists salary' : 'Ping back first'}
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              <strong className="text-foreground">1. Ping back:</strong> {active.salary.pingBackScript}
            </p>
            <p className="text-xs text-muted-foreground">
              <strong className="text-foreground">2. Range:</strong> {active.salary.rangeScript}
            </p>
          </div>

          <div className="flex flex-col gap-1.5 rounded-md border border-border/60 p-3">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Availability &amp; Notice Period
            </h3>
            {editing && draft ? (
              <Textarea
                rows={3}
                value={draft.noticePeriodScript}
                onChange={(event) =>
                  setDraft({ ...draft, noticePeriodScript: event.target.value })
                }
              />
            ) : (
              <p className="text-xs text-muted-foreground">{active.noticePeriodScript}</p>
            )}
          </div>
        </section>

        <section className="flex flex-col gap-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Tailored Questions
              </span>
              {(active.closingQuestions.signalLabels ?? []).map((label) => (
                <Badge key={label} variant="outline" className="text-[11px] font-normal">
                  {label}
                </Badge>
              ))}
            </div>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={saving}
              onClick={() => void handleShuffleQuestions()}
              className="h-7 px-2 text-xs"
              title="Swap to another set of tailored questions for this company, industry, and stack"
            >
              <Shuffle className="size-3.5" aria-hidden="true" />
              Shuffle questions
            </Button>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Questions for Recruiter
              </h3>
              <ul className="list-disc space-y-1.5 pl-4 text-xs text-muted-foreground">
                {active.closingQuestions.recruiter.map((q, index) => (
                  <li key={index}>{q}</li>
                ))}
              </ul>
            </div>
            <div className="flex flex-col gap-1.5">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Questions for Hiring Manager
              </h3>
              <ul className="list-disc space-y-1.5 pl-4 text-xs text-muted-foreground">
                {active.closingQuestions.hiringManager.map((q, index) => (
                  <li key={index}>{q}</li>
                ))}
              </ul>
            </div>
          </div>
        </section>
      </CardContent>
    </Card>
  );
}
