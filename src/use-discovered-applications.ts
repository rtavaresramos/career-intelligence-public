import * as React from 'react';
import type { JobApplication, StorageRepository } from './domain/types.ts';

export function useDiscoveredApplications(
  repository: StorageRepository,
  applications: JobApplication[],
  setApplications: React.Dispatch<React.SetStateAction<JobApplication[]>>,
  enabled: boolean,
) {
  React.useEffect(() => {
    if (!enabled) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    const loadedIds = new Set(applications.map(({ id }) => id));

    async function refresh() {
      try {
        const fresh = await repository.listApplications();
        if (!active) return;
        const discovered = fresh.filter((job) => job.discoveredAt && !loadedIds.has(job.id));
        if (discovered.length > 0) {
          setApplications((current) => current === applications ? [...discovered, ...current] : current);
        }
      } catch {
        // Keep the current queue visible and retry on the next refresh.
      } finally {
        if (active) timer = setTimeout(refresh, 5_000);
      }
    }

    void refresh();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [applications, enabled, repository, setApplications]);
}
