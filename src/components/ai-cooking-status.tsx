import { Sparkles } from 'lucide-react';
import * as React from 'react';

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export async function ensureMinDuration(startedAt: number, minMs = 850): Promise<void> {
  if (prefersReducedMotion()) return;
  const elapsed = Date.now() - startedAt;
  const remaining = minMs - elapsed;
  if (remaining > 0) {
    await new Promise((resolve) => window.setTimeout(resolve, remaining));
  }
}

export interface AiCookingStatusProps {
  steps: readonly string[];
  stepIntervalMs?: number;
  compact?: boolean;
}

export function AiCookingStatus({
  steps,
  stepIntervalMs = 340,
  compact = false,
}: AiCookingStatusProps) {
  const [stepIndex, setStepIndex] = React.useState(0);

  React.useEffect(() => {
    setStepIndex(0);
    if (steps.length <= 1) return;
    const timer = window.setInterval(() => {
      setStepIndex((prev) => (prev < steps.length - 1 ? prev + 1 : prev));
    }, stepIntervalMs);
    return () => window.clearInterval(timer);
  }, [steps, stepIntervalMs]);

  const activeLabel = steps[stepIndex] ?? 'Analyzing…';

  return (
    <div
      role="status"
      aria-live="polite"
      className={`flex flex-col gap-2.5 rounded-xl border border-primary/30 bg-primary/5 ${compact ? 'p-3' : 'p-4'}`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-medium text-foreground">
          <Sparkles className="size-3.5 animate-pulse text-primary" aria-hidden="true" />
          <span>{activeLabel}</span>
        </div>
        <span className="font-mono text-[10px] text-primary/80">
          {stepIndex + 1}/{steps.length}
        </span>
      </div>

      <div className="h-1 w-full overflow-hidden rounded-full bg-surface">
        <div className="ci-ai-shimmer h-full w-full rounded-full" />
      </div>

      {!compact && (
        <div className="grid gap-1.5 pt-0.5" aria-hidden="true">
          <div className="ci-ai-skeleton h-2.5 w-11/12 rounded" />
          <div className="ci-ai-skeleton h-2.5 w-3/4 rounded" />
        </div>
      )}
    </div>
  );
}
