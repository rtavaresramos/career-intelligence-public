import { createDiscoveryJsonClient } from './discovery-http.mjs';
import { LIMITS } from './validation.mjs';

const decodeEntity = (entity, name) => {
  const values = { amp: '&', lt: '<', gt: '>', nbsp: ' ', quot: '"', apos: "'" };
  const key = name.toLowerCase();
  if (Object.hasOwn(values, key)) return values[key];
  if (!key.startsWith('#')) return entity;
  const hex = key.startsWith('#x');
  const code = Number.parseInt(key.slice(hex ? 2 : 1), hex ? 16 : 10);
  return code <= 0x10ffff && (code < 0xd800 || code > 0xdfff) ? String.fromCodePoint(code) : ' ';
};

function decodeHtmlEntities(text) {
  return text.replace(/&(amp|lt|gt|nbsp|quot|apos|#\d{1,7}|#x[\da-f]{1,6});/gi, decodeEntity);
}

export function descriptionText(value, encodedHtml = false) {
  if (typeof value !== 'string') return '';
  const text = encodedHtml
    ? decodeHtmlEntities(decodeHtmlEntities(value))
      .replace(/<!--[\s\S]*?(?:-->|$)/g, ' ')
      .replace(/<(script|style|template)\b[^<>]*>[\s\S]*?(?:<\/\1\s*>|$)/gi, ' ')
      .replace(/<\/?(?:p|br|li|div|h[1-6]|section)\b[^<>]*>/gi, '\n')
      .replace(/<[^<>]*>/g, ' ')
    : value;
  return text.replace(/[<>\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, ' ')
    .replace(/[^\S\r\n]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

const providers = {
  greenhouse: {
    endpoint: (board) => `https://boards-api.greenhouse.io/v1/boards/${board}/jobs?content=true`,
    jobs: (payload) => payload?.jobs,
    map: (job) => job?.internal_job_id === null ? null : {
      role: job?.title,
      url: job?.absolute_url,
      location: job?.location?.name,
      description: descriptionText(job?.content, true),
    },
  },
  lever: {
    endpoint: (board, region) => `https://api.${region === 'eu' ? 'eu.' : ''}lever.co/v0/postings/${board}?mode=json&limit=100`,
    jobs: (payload) => payload,
    map: (job) => ({
      role: job?.text,
      url: job?.hostedUrl,
      location: job?.categories?.location,
      description: descriptionText(job?.descriptionPlain),
    }),
  },
  ashby: {
    endpoint: (board) => `https://api.ashbyhq.com/posting-api/job-board/${board}`,
    jobs: (payload) => payload?.jobs,
    map: (job) => job?.isListed !== true ? null : {
      role: job.title,
      url: job.jobUrl,
      location: job.location,
      description: descriptionText(job.descriptionPlain),
    },
  },
};

function checkedListing(job, company) {
  if (!job || typeof job.role !== 'string' || !job.role.trim() || job.role.length > LIMITS.roleMax
    || !job.description || job.description.length > LIMITS.jobDescriptionMax
    || typeof job.url !== 'string' || job.url.length > LIMITS.sourceUrlMax) return null;
  const url = URL.parse(job.url);
  if (!url || url.protocol !== 'https:' || url.username || url.password || url.port) return null;
  const location = typeof job.location === 'string' ? job.location.trim().slice(0, LIMITS.locationMax) : undefined;
  return { company, role: job.role.trim(), location, url: url.href, description: job.description };
}

export function createPublicJobSourceAdapter({ id, board, company, region = 'global' }, readJson = createDiscoveryJsonClient()) {
  if (!Object.hasOwn(providers, id) || typeof board !== 'string' || !/^[a-z\d][a-z\d_-]{0,127}$/i.test(board)
    || typeof company !== 'string' || !company.trim() || company.length > LIMITS.companyMax
    || (region !== 'global' && (id !== 'lever' || region !== 'eu'))) {
    throw new TypeError('DISCOVERY_SOURCE_CONFIGURATION');
  }
  const provider = providers[id];
  const endpoint = provider.endpoint(board, region);
  return {
    id,
    scheduleKey: JSON.stringify([id, region, board.toLowerCase()]),
    async listJobs(signal) {
      const rows = provider.jobs(await readJson(endpoint, signal));
      if (!Array.isArray(rows) || rows.length > 500) throw new Error('DISCOVERY_SOURCE_RESPONSE');
      return rows.map((row) => checkedListing(provider.map(row), company.trim())).filter(Boolean);
    },
  };
}
