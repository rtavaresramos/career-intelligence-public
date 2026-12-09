import { AccordionContent, AccordionItem, AccordionTrigger, Badge, Button } from '@personal-platform/ui';
import { Lock } from 'lucide-react';
import * as React from 'react';
import type { StorageRepository } from '../domain/types.ts';
import { PROFILE_SECTION_TRIGGER_ID } from './profile-section-focus.ts';
import { SourcesPanel } from './sources-panel.tsx';

interface ProfileSourcesAccordionProps {
  unlocked: boolean;
  lockReason: string;
  enabledSourcesCount: number;
  totalSourcesCount: number;
  repository: StorageRepository;
  onCapture: React.MouseEventHandler<HTMLButtonElement>;
  onPreferencesChange?: (preferences: Record<string, boolean>) => void;
  onActivateDefaultSources?: () => Promise<void>;
  onGoToDocuments: () => void;
  onRequestOpen?: () => void;
}

export function sourcesAccordionLabel(enabledSourcesCount: number, totalSourcesCount: number) {
  return `Job sources — ${enabledSourcesCount} of ${totalSourcesCount} selected`;
}

export function ProfileSourcesAccordion({
  unlocked,
  lockReason,
  enabledSourcesCount,
  totalSourcesCount,
  repository,
  onCapture,
  onPreferencesChange,
  onActivateDefaultSources,
  onGoToDocuments,
  onRequestOpen,
}: ProfileSourcesAccordionProps) {
  const [activating, setActivating] = React.useState(false);

  const activate = async () => {
    if (!onActivateDefaultSources || activating) return;
    setActivating(true);
    try {
      await onActivateDefaultSources();
    } finally {
      setActivating(false);
    }
  };

  return (
    <AccordionItem value="fontes">
      <AccordionTrigger
        id={PROFILE_SECTION_TRIGGER_ID.fontes}
        aria-label={sourcesAccordionLabel(enabledSourcesCount, totalSourcesCount)}
        aria-describedby={unlocked ? undefined : 'sources-lock-reason'}
      >
        <span className="flex min-w-0 flex-wrap items-center gap-2">
          <span>Job sources</span>
          {unlocked ? (
            <Badge variant="outline" className="font-mono tabular-nums">
              {enabledSourcesCount}/{totalSourcesCount} selected
            </Badge>
          ) : (
            <Badge variant="outline" className="gap-1">
              <Lock className="size-3" aria-hidden="true" />
              Locked
            </Badge>
          )}
        </span>
      </AccordionTrigger>
      {!unlocked && (
        <div className="flex flex-col items-start gap-3 px-4 pb-4">
          <p id="sources-lock-reason" className="text-xs text-foreground sm:text-sm [overflow-wrap:anywhere]">
            {lockReason}
          </p>
          <Button variant="glass-accent" onClick={onGoToDocuments}>Go to Documents</Button>
        </div>
      )}
      {unlocked && (
        <AccordionContent className="flex flex-col gap-3">
          {enabledSourcesCount === 0 && onActivateDefaultSources && (
            <Button variant="glass-accent" disabled={activating} onClick={() => void activate()}>
              {activating ? 'Activating…' : 'Enable sources'}
            </Button>
          )}
          <div className="min-w-0 max-w-full [overflow-wrap:anywhere]">
            <SourcesPanel
              repository={repository}
              onCapture={onCapture}
              onPreferencesChange={onPreferencesChange}
              onError={onRequestOpen}
            />
          </div>
        </AccordionContent>
      )}
    </AccordionItem>
  );
}
