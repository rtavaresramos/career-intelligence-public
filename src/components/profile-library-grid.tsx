import type { ReactNode } from 'react';

interface ProfileLibraryGridProps {
  summary: ReactNode;
  evidence: ReactNode;
  suggestions: ReactNode;
  progress: ReactNode;
  accordions: ReactNode;
}

export function ProfileLibraryGrid({
  summary,
  evidence,
  suggestions,
  progress,
  accordions,
}: ProfileLibraryGridProps) {
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_clamp(320px,28%,420px)]">
      <div className="flex min-w-0 flex-col gap-5">
        {summary}
        {evidence}
        {suggestions}
      </div>
      <div className="flex min-w-0 flex-col gap-5">
        {progress}
        {accordions}
      </div>
    </div>
  );
}
