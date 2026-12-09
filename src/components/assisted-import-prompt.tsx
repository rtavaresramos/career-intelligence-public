import { Button, Input, Textarea } from '@personal-platform/ui';
import { ChevronDown, ClipboardCopy } from 'lucide-react';
import * as React from 'react';
import { buildAssistedImportPrompt } from '../domain/assisted-import.ts';
import { desiredPositions, type ProfileSummary } from '../domain/profile.ts';
import { formatProfileSalary, formatProfileWork } from '../domain/profile-preferences.ts';
import type { ApplicationMode } from '../domain/types.ts';
import { CI_TAP } from '../motion.ts';

interface AssistedImportPromptProps {
  source: { id: string; name: string };
  mode: ApplicationMode;
  profile?: ProfileSummary;
  expanded: boolean;
  startsGroup: boolean;
  endsGroup: boolean;
  onExpand: () => void;
  onToggle: () => void;
}

export function AssistedImportPrompt({ source, mode, profile, expanded, startsGroup, endsGroup, onExpand, onToggle }: AssistedImportPromptProps) {
  const [edits, setEdits] = React.useState<Partial<Record<'titles' | 'work' | 'salary' | 'notes', string>>>({});
  const [error, setError] = React.useState(false);
  const [feedback, setFeedback] = React.useState('');
  const titleRef = React.useRef<HTMLInputElement>(null);
  const promptRef = React.useRef<HTMLTextAreaElement>(null);
  const baseId = `import-${source.id}`;
  const values = {
    titles: desiredPositions(profile).join(', '),
    work: profile ? formatProfileWork(profile) : '',
    salary: profile ? formatProfileSalary(profile) : '',
    notes: '',
    ...edits,
  };
  const labels = {
    titles: 'Job titles',
    work: 'Location and work arrangement',
    salary: 'Salary range',
    notes: 'Additional criteria',
  };
  const criteria = (Object.keys(labels) as Array<keyof typeof labels>)
    .filter((key) => values[key].trim())
    .map((key) => `${labels[key]}: ${values[key].trim()}`)
    .join('\n');
  const prompt = values.titles.trim() && typeof window !== 'undefined'
    ? buildAssistedImportPrompt({
        workspaceUrl: window.location.href,
        enabledSources: [source.name],
        criteria,
        mode,
      })
    : '';

  function change(field: keyof typeof labels, value: string) {
    setEdits((current) => ({ ...current, [field]: value }));
    if (field === 'titles' && value.trim()) setError(false);
    setFeedback('');
  }

  async function copyPrompt() {
    onExpand();
    if (!prompt) {
      setError(true);
      requestAnimationFrame(() => titleRef.current?.focus());
      return;
    }
    try {
      await navigator.clipboard.writeText(prompt);
      setFeedback('Prompt copied. Paste it into your desktop agent.');
    } catch {
      requestAnimationFrame(() => {
        promptRef.current?.focus();
        promptRef.current?.select();
      });
      setFeedback('Clipboard unavailable. Copy the selected prompt manually.');
    }
  }

  return (
    <section
      className="ci-source-card min-w-0 border border-hairline bg-card"
      data-expanded={expanded}
      data-group-start={startsGroup}
      data-group-end={endsGroup}
    >
      <div className="flex items-center gap-2 px-2 py-1">
        <h2 className="min-w-0 flex-1">
          <button
            id={`${baseId}-trigger`}
            aria-expanded={expanded}
            aria-controls={`${baseId}-panel`}
            type="button"
            onClick={onToggle}
            className="flex w-full items-center justify-between gap-2 rounded-md p-2 text-left font-semibold hover:bg-muted/40 focus-visible:outline-2 focus-visible:outline-ring"
          >
            {source.name}
            <ChevronDown aria-hidden="true" className={`size-4 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none ${expanded ? 'rotate-180' : ''}`} />
          </button>
        </h2>
      </div>
      <div
        id={`${baseId}-panel`}
        aria-labelledby={`${baseId}-trigger`}
        inert={!expanded}
        className="ci-source-card-panel"
      >
        <div className="min-h-0 overflow-hidden">
          <div className="grid gap-6 border-t border-hairline p-4 sm:grid-cols-2 sm:p-6">
            <form className="grid min-w-0 content-start gap-4" noValidate onSubmit={(event) => {
              event.preventDefault();
              void copyPrompt();
            }}>
              <div className="grid gap-1">
                <label htmlFor={`${baseId}-titles`} className="text-sm font-medium">Job titles (required)</label>
                <Input
                  ref={titleRef}
                  id={`${baseId}-titles`}
                  value={values.titles}
                  required
                  aria-invalid={error}
                  aria-describedby={error ? `${baseId}-error` : undefined}
                  onChange={(event) => change('titles', event.target.value)}
                  placeholder="Example: Frontend engineer"
                />
                {error && <p id={`${baseId}-error`} role="alert" className="text-sm text-destructive">Enter at least one job title to copy this prompt.</p>}
              </div>
              {(['work', 'salary'] as const).map((field) => (
                <div className="grid gap-1" key={field}>
                  <label htmlFor={`${baseId}-${field}`} className="text-sm font-medium">{labels[field]}</label>
                  <Input id={`${baseId}-${field}`} value={values[field]} onChange={(event) => change(field, event.target.value)} />
                </div>
              ))}
              <div className="grid gap-1">
                <label htmlFor={`${baseId}-notes`} className="text-sm font-medium">Additional criteria</label>
                <Textarea id={`${baseId}-notes`} rows={3} value={values.notes} onChange={(event) => change('notes', event.target.value)} />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button type="submit" variant="glass-accent" className={CI_TAP}>
                  <ClipboardCopy aria-hidden="true" className="size-4" />
                  Copy import prompt
                </Button>
                <p role="status" className="text-sm text-muted-foreground">{feedback}</p>
              </div>
            </form>
            <div className="flex min-w-0 flex-col gap-2">
              <label htmlFor={`${baseId}-preview`} className="text-sm font-medium">Prompt preview</label>
              <Textarea
                ref={promptRef}
                id={`${baseId}-preview`}
                aria-label="Import prompt"
                readOnly
                rows={12}
                value={prompt}
                placeholder="Enter a job title to generate the prompt."
                className="min-h-72 flex-1 resize-none text-sm leading-relaxed sm:min-h-96"
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
