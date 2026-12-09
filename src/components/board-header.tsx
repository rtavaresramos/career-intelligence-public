import { AppWordmark, Badge, Banner, Button } from '@personal-platform/ui';
import { Plus, RotateCcw } from 'lucide-react';
import type { ApplicationMode } from '../domain/types.ts';

export interface BoardHeaderProps {
  mode: ApplicationMode;
  showCreateAction: boolean;
  defaultHref: string;
  resetting: boolean;
  resetFeedback: string | null;
  onCreateNew: () => void;
  onResetDemo: () => void;
}

export function BoardHeader({
  mode,
  showCreateAction,
  defaultHref,
  resetting,
  resetFeedback,
  onCreateNew,
  onResetDemo,
}: BoardHeaderProps) {
  return (
    <>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 focus:rounded-full focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-primary-foreground focus:shadow-md focus:outline-2 focus:outline-offset-2 focus:outline-ring"
        onClick={(event) => {
          event.preventDefault();
          const target = document.getElementById('main-content');
          target?.focus();
          target?.scrollIntoView({ block: 'start' });
        }}
      >
        Skip to main content
      </a>
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-hairline pb-4">
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <a
              href={defaultHref}
              className="inline-flex items-center rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <AppWordmark name="Career Intelligence" />
            </a>
            {mode === 'demo' && <Badge variant="outline">Demo mode</Badge>}
          </div>
          <p className="text-sm text-muted-foreground">
            Organize your applications, documents, and next steps.
          </p>
        </div>

        {showCreateAction && (
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="glass-accent" size="md" onClick={onCreateNew}>
              <Plus className="size-4" />
              Add a job
            </Button>
          </div>
        )}
      </header>

      {mode === 'demo' && (
        <Banner variant="warning" dismissible={false}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span>
              <strong>Demo mode:</strong> the example data is synthetic and stays in this browser.
              Your personal data is kept separately.
              {resetFeedback ? ` ${resetFeedback}` : ''}
            </span>
            <Button
              variant="glass"
              size="sm"
              optimisticStatus={resetting ? 'pending' : 'idle'}
              onClick={onResetDemo}
            >
              <RotateCcw className="size-3.5" />
              Reset demo
            </Button>
          </div>
        </Banner>
      )}
    </>
  );
}
