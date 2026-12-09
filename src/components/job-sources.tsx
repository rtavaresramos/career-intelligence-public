import { Button } from '@personal-platform/ui';
import * as React from 'react';
import { AssistedImportPrompt } from './assisted-import-prompt.tsx';
import sources from '../domain/job-sources.json';
import type { ProfileSummary } from '../domain/profile.ts';
import type { ApplicationMode } from '../domain/types.ts';

interface JobSourcesProps {
  mode: ApplicationMode;
  profile?: ProfileSummary;
  onCapture: () => void;
}

export function JobSources({ mode, profile, onCapture }: JobSourcesProps) {
  const [expandedSource, setExpandedSource] = React.useState<string | null>(null);

  const expandedIndex = sources.findIndex(({ id }) => id === expandedSource);

  return (
    <main id="main-content" tabIndex={-1} aria-labelledby="job-sources-title" className="grid gap-5 outline-none">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h1 id="job-sources-title" className="text-xl font-semibold">Job sources</h1>
          <p className="text-sm text-muted-foreground">
            Open a source to review your search criteria and copy a prompt for your desktop agent.
          </p>
          {mode === 'demo' && <p className="text-sm text-muted-foreground">The demo prompt uses fictional listings.</p>}
        </div>
        <Button type="button" variant="glass" onClick={onCapture}>Add a job from a listing</Button>
      </header>
      <div className="grid">
        {sources.map((source, index) => (
          <AssistedImportPrompt
            key={source.id}
            source={source}
            mode={mode}
            profile={profile}
            expanded={source.id === expandedSource}
            startsGroup={index === 0 || index === expandedIndex + 1}
            endsGroup={index === sources.length - 1 || index === expandedIndex - 1}
            onExpand={() => setExpandedSource(source.id)}
            onToggle={() => setExpandedSource((current) => current === source.id ? null : source.id)}
          />
        ))}
      </div>
    </main>
  );
}
