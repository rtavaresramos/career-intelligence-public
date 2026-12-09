import catalog from '../src/domain/job-sources.json' with { type: 'json' };
import { createAllowlistLogger } from './logger.mjs';
import { LIMITS } from './validation.mjs';

const DAY_MS = 24 * 60 * 60 * 1000;
const CHECK_INTERVAL_MS = 60_000;
const TIER_ONE = new Set(catalog.filter((source) => source.mode === 'API/Feed oficial').map((source) => source.id));

/**
 * @typedef {{ company: string, role: string, description: string, url: string, location?: string }} SourceJob
 * @typedef {{ id: string, scheduleKey?: string, listJobs: (signal: AbortSignal) => Promise<SourceJob[]> }} JobSourceAdapter
 */

function validateListing(job) {
  if (typeof job?.description !== 'string' || job.description.length > LIMITS.jobDescriptionMax) return null;
  const url = URL.parse(job.url);
  if (!url || url.protocol !== 'https:' || url.username || url.password || url.port) return null;
  // The source contract accepts plain text. Drop descriptions containing markup.
  if (/[<>\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(job.description)) return null;
  return {
    company: job.company,
    role: job.role,
    jobDescription: job.description,
    sourceUrl: url.href,
    location: job.location,
  };
}

export function createDiscovery({ repository, adapters = [], logger = createAllowlistLogger(), timeoutMs = 5_000, now = Date.now }) {
  const sources = adapters.filter(({ id, kind }) => TIER_ONE.has(id) || kind === 'api-anything' || kind === 'techmap');
  const hasScheduledBoards = sources.some((source) => source.scheduleKey);
  let running;
  let timer;

  function report(code) {
    logger.warn({ event: 'job_discovery', route: '/api/job-sources', code });
  }

  async function collect(adapter, profile) {
    const controller = new AbortController();
    let deadline;
    try {
      const canRead = adapter.scheduleKey
        ? repository.discoverySchedule.claim(adapter.scheduleKey, adapter.id, now(), DAY_MS)
        : repository.listSourcePreferences()[adapter.id] !== false;
      if (!canRead) return { source: adapter.id, status: 'skipped', added: 0 };
      let added = 0;
      let insertFailed = false;
      const jobs = await Promise.race([
        adapter.listJobs(controller.signal, profile),
        new Promise((_, reject) => {
          deadline = setTimeout(() => {
            reject(new Error('timeout'));
            controller.abort();
          }, adapter.kind === 'api-anything' ? Math.max(timeoutMs, 25_000) : timeoutMs);
        }),
      ]);
      if (!Array.isArray(jobs) || jobs.length > 500) throw new Error('invalid response');
      for (const job of jobs) {
        const listing = validateListing(job);
        if (!listing) {
          report('DISCOVERY_INVALID_JOB');
          continue;
        }
        try {
          if (repository.createDiscoveredApplication(listing, adapter.id)) added++;
        } catch {
          insertFailed = true;
          report('DISCOVERY_INSERT_FAILED');
        }
      }
      return { source: adapter.id, status: insertFailed ? 'partial' : 'ok', added };
    } catch {
      report(controller.signal.aborted ? 'DISCOVERY_TIMEOUT' : 'DISCOVERY_SOURCE_FAILED');
      return { source: adapter.id, status: 'failed', added: 0 };
    } finally {
      clearTimeout(deadline);
    }
  }

  function run(profile) {
    if (!sources.length) return Promise.resolve([]);
    if (!running) {
      running = Promise.resolve().then(async () => {
        const results = [];
        for (const adapter of sources) results.push(await collect(adapter, profile));
        return results;
      }).finally(() => { running = undefined; });
    }
    return running;
  }

  function runForReadyProfile() {
    try {
      if (repository.profiles.read().profile.targetRole.trim()) void run();
    } catch {
      report('DISCOVERY_RUN_FAILED');
    }
  }

  return {
    configured: sources.length > 0,
    sourceIds: [...new Set(sources.map(({ id }) => id))],
    run,
    start(intervalMs = hasScheduledBoards ? CHECK_INTERVAL_MS : DAY_MS) {
      if (!sources.length || timer) return;
      timer = setInterval(runForReadyProfile, intervalMs);
      timer.unref();
      if (hasScheduledBoards) runForReadyProfile();
    },
    async stop() {
      clearInterval(timer);
      timer = undefined;
      await running;
    },
  };
}
