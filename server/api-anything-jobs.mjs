import { execFile } from 'node:child_process';
import path from 'node:path';
import { promisify } from 'node:util';
import catalog from '../src/domain/job-sources.json' with { type: 'json' };
import { LIMITS } from './validation.mjs';

const exec = promisify(execFile);
const manualSources = new Set(catalog.filter((entry) => entry.mode === 'Importação assistida').map((entry) => entry.id));
const operationName = /^[a-zA-Z][a-zA-Z0-9_-]{0,63}$/;
const fields = ['company', 'role', 'description', 'url', 'location'];
const descriptionFallback = 'Descrição incompleta. Consulte o anúncio de origem para ver os detalhes.';

function clean(value, max) {
  return typeof value === 'string' ? value.replace(/<[^>]*>/g, ' ').replace(/[<>\x00-\x08\x0b\x0c\x0e-\x1f]/g, ' ').trim().slice(0, max) : '';
}

function listing(row, mapping) {
  const read = (field) => mapping[field] && Object.hasOwn(row, mapping[field]) ? row[mapping[field]] : undefined;
  const company = clean(read('company'), LIMITS.companyMax);
  const role = clean(read('role'), LIMITS.roleMax);
  const rawUrl = read('url');
  const url = typeof rawUrl === 'string' && rawUrl.length <= LIMITS.sourceUrlMax ? URL.parse(rawUrl) : null;
  if (!company || !role || !url || url.protocol !== 'https:' || url.username || url.password || url.port) return null;
  return {
    company, role, url: url.href,
    description: clean(read('description'), LIMITS.jobDescriptionMax) || descriptionFallback,
    location: clean(read('location'), LIMITS.locationMax) || undefined,
  };
}

export function loadApiAnythingAdapters(env = process.env, execute = exec) {
  const raw = env.CAREER_INTELLIGENCE_API_ANYTHING_SOURCES;
  if (!raw) return [];
  try {
    const executable = env.CAREER_INTELLIGENCE_API_ANYTHING_BIN;
    const entries = JSON.parse(raw);
    if (!Array.isArray(entries) || !executable || !path.isAbsolute(executable)) throw new Error();
    const seen = new Set();
    return entries.map(({ id, site, operation, args = {}, mapping, accessReference }) => {
      const reference = typeof accessReference === 'string' ? URL.parse(accessReference) : null;
      if (!manualSources.has(id) || seen.has(id) || !operationName.test(site ?? '')
        || !operationName.test(operation ?? '') || reference?.protocol !== 'https:'
        || !mapping || !['company', 'role', 'url'].every((field) => typeof mapping[field] === 'string')
        || fields.some((field) => mapping[field] !== undefined && !operationName.test(mapping[field]))) throw new Error();

      const parameters = Object.entries(args).map(([key, value]) => {
        if (!operationName.test(key) || typeof value !== 'string' || value.length > 200 || /[\x00-\x1f]/.test(value)) {
          throw new Error();
        }
        return `${key}=${value}`;
      });
      seen.add(id);
      return {
        id, kind: 'api-anything',
        async listJobs(signal) {
          const { stdout } = await execute(executable, [
            'call', site, operation, ...parameters, '--max-tier', '1',
          ], {
            signal, maxBuffer: 1_000_000, timeout: 20_000,
            env: { PATH: env.PATH, HOME: env.HOME },
          });
          const result = JSON.parse(stdout);
          if (!result.ok || result.tier !== 1 || result.truncated || !Array.isArray(result.data)
            || result.data.length > 500) throw new Error('JOB_SEARCH_INVALID_RESPONSE');
          const rows = result.data.filter((row) => row && typeof row === 'object').map((row) => listing(row, mapping)).filter(Boolean);
          if (!rows.length && result.data.length) throw new Error('JOB_SEARCH_INVALID_MAPPING');
          return rows;
        },
      };
    });
  } catch {
    throw new Error('JOB_SEARCH_CONFIG_INVALID');
  }
}
