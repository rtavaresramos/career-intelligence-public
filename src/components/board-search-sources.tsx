import { Button } from '@personal-platform/ui';
import { useRef, useState } from 'react';
import sources from '../domain/job-sources.json';
import type { StorageRepository } from '../domain/types.ts';
import { CI_TAP } from '../motion.ts';
import { LinkedinAssistedImport } from './linkedin-assisted-import.tsx';

export function BoardSearchSources({ repository, onJobsDiscovered }: {
  repository: StorageRepository;
  onJobsDiscovered?: () => void;
}) {
  const inFlight = useRef(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState('');

  async function search() {
    if (inFlight.current || !repository.searchJobSources) return;
    inFlight.current = true;
    setPending(true);
    setMessage('');
    try {
      const results = await repository.searchJobSources();
      const added = results.reduce((total, result) => total + result.added, 0);
      const issues = results.filter(({ status }) => status === 'failed' || status === 'partial')
        .map(({ source }) => sources.find(({ id }) => id === source)?.name ?? source);
      setMessage(results.every(({ status }) => status === 'skipped')
        ? 'No configured source was available to search now.'
        : `${added} new jobs in To review.${issues.length ? ` Incomplete search in ${issues.join(', ')}.` : ''}`);
      if (added) onJobsDiscovered?.();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not search jobs.');
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  }

  return <>
    {repository.searchJobSources && (
      <Button type="button" variant="glass" className={CI_TAP} disabled={pending} onClick={search}>
        {pending ? 'Searching jobs…' : 'Search jobs now'}
      </Button>
    )}
    <LinkedinAssistedImport />
    {message && <p role="status" className="basis-full text-sm text-muted-foreground">{message}</p>}
  </>;
}