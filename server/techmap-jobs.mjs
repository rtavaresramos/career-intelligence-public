import { descriptionText } from './discovery-adapters.mjs';
import { createDiscoveryJsonClient } from './discovery-http.mjs';
import { LIMITS } from './validation.mjs';

const HOST = 'daily-international-job-postings.p.rapidapi.com';
const PORTALS = ['linkedin', 'xing', 'stepstone', 'wellfound'];
const DAY = 86_400_000;

function text(value, max) {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

export function loadTechmapAdapters(env = process.env, readJson, now = Date.now) {
  const key = env.CAREER_INTELLIGENCE_TECHMAP_KEY?.trim();
  if (!key) return [];

  const fallbackTitle = text(env.CAREER_INTELLIGENCE_TECHMAP_TITLE, LIMITS.roleMax);
  const city = text(env.CAREER_INTELLIGENCE_TECHMAP_CITY, LIMITS.locationMax);
  const countryCode = (env.CAREER_INTELLIGENCE_TECHMAP_COUNTRY ?? 'de').toLowerCase();
  if (!/^[a-z]{2}$/.test(countryCode)) throw new Error('TECHMAP_CONFIG_INVALID');

  const request = readJson ?? createDiscoveryJsonClient({
    hosts: new Set([HOST]),
    headers: { 'x-rapidapi-key': key, 'x-rapidapi-host': HOST },
  });

  return PORTALS.map((id) => ({
    id,
    kind: 'techmap',
    async listJobs(signal, profile) {
      const title = text(profile?.targetRoles?.find((role) => typeof role === 'string' && role.trim())
        || profile?.targetRole, LIMITS.roleMax) || fallbackTitle;
      if (!title) throw new Error('TECHMAP_TARGET_ROLE_REQUIRED');
      const current = now();
      const params = new URLSearchParams({
        countryCode, portal: id, title,
        dateCreatedMin: new Date(current - 6 * DAY).toISOString().slice(0, 10),
        dateCreatedMax: new Date(current).toISOString().slice(0, 10),
      });
      if (city) params.set('city', city);
      const response = await request(`https://${HOST}/api/v2/jobs/search?${params}`, signal);
      if (!Array.isArray(response?.result) || response.result.length > 10) throw new Error('TECHMAP_INVALID_RESPONSE');

      return response.result.flatMap((job) => {
        if (job?.portal?.toLowerCase?.() !== id) return [];
        const posting = job.jsonLD;
        const validThrough = Date.parse(posting?.validThrough);
        if (validThrough < current) return [];
        const company = text(posting?.hiringOrganization?.name || job.company, LIMITS.companyMax);
        const role = text(posting?.title || job.title, LIMITS.roleMax);
        const url = typeof posting?.url === 'string' && posting.url.length <= LIMITS.sourceUrlMax ? URL.parse(posting.url) : null;
        if (!company || !role || url?.protocol !== 'https:' || url.username || url.password || url.port) return [];
        url.hash = '';
        for (const name of [...url.searchParams.keys()]) {
          if (/^utm_/i.test(name)) url.searchParams.delete(name);
        }
        const description = descriptionText(posting.description, true).slice(0, LIMITS.jobDescriptionMax);
        return [{
          company, role, url: url.href,
          location: [text(job.city, LIMITS.locationMax), text(job.countryCode, 2)].filter(Boolean).join(', ').slice(0, LIMITS.locationMax),
          description: description || 'Descrição incompleta. Consulte o anúncio de origem para ver os detalhes.',
        }];
      });
    },
  }));
}
