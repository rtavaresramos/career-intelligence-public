import { readFileSync, mkdtempSync, rmSync, existsSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { SqliteStorageRepository, resolvePrivateDataDir } from '../server/db.mjs';
import { validateCreatePayload } from '../server/validation.mjs';

export function validateJobs(value) {
  if (!Array.isArray(value) || value.length > 500) throw new Error('Expected array of at most 500 jobs');
  return value.map((job, i) => {
    if (!job || typeof job !== 'object' || Array.isArray(job)) throw new Error(`Invalid job ${i}`);
    if (job.status !== undefined && job.status !== 'Para avaliar') throw new Error(`Job ${i}: status must be Para avaliar`);
    const checked = validateCreatePayload({ company: job.company, role: job.role, jobDescription: job.jobDescription, location: job.location, sourceUrl: job.sourceUrl, assistedCapture: true });
    if (!checked.ok) throw new Error(`Job ${i}: ${checked.code}`);
    const url = new URL(checked.value.sourceUrl);
    if (url.protocol !== 'https:' || url.username || url.password) throw new Error(`Job ${i}: HTTPS URL without credentials required`);
    return checked.value;
  });
}
export function importJobs(repository, jobs, source = 'json-import') {
  let added = 0;
  for (const job of validateJobs(jobs)) if (repository.createDiscoveredApplication(job, source)) added++;
  return { added, skipped: jobs.length - added };
}
export function main(args) {
  let file, dataDir, source = 'json-import', dryRun = false;
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--dry-run') dryRun = true;
    else if (['--file', '--data-dir', '--source'].includes(arg)) {
      const value = args[++i];
      if (!value || value.startsWith('--')) throw new Error(`Missing value: ${arg}`);
      if (arg === '--file') file = value;
      if (arg === '--data-dir') dataDir = value;
      if (arg === '--source') source = value;
    } else throw new Error(`Unknown argument: ${arg}`);
  }
  if (!file || !/^[a-z0-9][a-z0-9-]{0,79}$/.test(source)) throw new Error('Usage: --file jobs.json [--data-dir DIR] [--source ID] [--dry-run]');
  const jobs = validateJobs(JSON.parse(readFileSync(file, 'utf8')));
  let temp, repo;
  try {
    if (dryRun) {
      temp = mkdtempSync(path.join(tmpdir(), 'ci-import-'));
      const original = path.join(resolvePrivateDataDir(dataDir), 'career.db');
      if (existsSync(original)) {
        const db = new DatabaseSync(original, { readOnly: true });
        try { const snapshot = path.join(temp, 'snapshot.db'); db.prepare('VACUUM INTO ?').run(snapshot); copyFileSync(snapshot, path.join(temp, 'career.db')); } finally { db.close(); }
      }
    }
    repo = new SqliteStorageRepository({ dataDir: temp || dataDir });
    console.log(JSON.stringify({ dryRun, ...importJobs(repo, jobs, source) }));
  } finally { repo?.close(); if (temp) rmSync(temp, { recursive: true, force: true }); }
}
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  try { main(process.argv.slice(2)); } catch (error) { console.error(error.message); process.exitCode = 1; }
}
