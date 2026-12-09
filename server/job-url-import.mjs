import OpenAI from 'openai';
import { extractHiringContactFromJd } from '../src/domain/hiring-contact.ts';

const DEFAULT_CLOUD_MODEL = 'gpt-4o-mini';
const DEFAULT_LOCAL_MODEL = 'qwen3.5:9b';
const DEFAULT_LOCAL_BASE_URL = 'http://127.0.0.1:11434/v1';
const FETCH_TIMEOUT_MS = 15_000;

function serviceError(message, status = 400, code = 'JOB_IMPORT_FAILED') {
  const error = new Error(message);
  error.status = status;
  error.code = code;
  return error;
}

function isLocalBaseUrl(url) {
  try {
    const parsed = new URL(url);
    return parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost' || parsed.hostname === '::1';
  } catch {
    return false;
  }
}

export function assertSafePublicUrl(rawUrl) {
  let parsed;
  try {
    parsed = new URL(String(rawUrl ?? '').trim());
  } catch {
    throw serviceError('Please enter a valid http(s) job URL.', 400, 'INVALID_URL');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw serviceError('Only http:// and https:// URLs are supported.', 400, 'INVALID_URL');
  }
  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost'
    || host === '::1'
    || host === '0.0.0.0'
    || host.endsWith('.local')
    || host.endsWith('.internal')
    || /^127\./.test(host)
    || /^10\./.test(host)
    || /^192\.168\./.test(host)
    || /^169\.254\./.test(host)
    || /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
  ) {
    throw serviceError('Private or local network URLs cannot be fetched.', 400, 'BLOCKED_URL');
  }
  return parsed;
}

const ENTITY_MAP = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ndash: '–',
  mdash: '—',
  bull: '•',
};

export function decodeHtmlEntities(text) {
  return String(text ?? '')
    .replace(/&#(\d+);/g, (_, num) => {
      const code = Number(num);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&([a-z]+);/gi, (match, name) => ENTITY_MAP[name.toLowerCase()] ?? match);
}

export function htmlToCleanText(html) {
  const withoutNoise = String(html ?? '')
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<svg\b[^>]*>[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ');

  const withBreaks = withoutNoise
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(?:p|div|section|article|h[1-6]|tr)>/gi, '\n\n')
    .replace(/<li\b[^>]*>/gi, '\n- ')
    .replace(/<\/li>/gi, '')
    .replace(/<[^>]+>/g, ' ');

  return decodeHtmlEntities(withBreaks)
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n[ \t]+/g, '\n')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function extractLinkedInJobId(url) {
  const parsed = typeof url === 'string' ? new URL(url) : url;
  if (!/(?:^|\.)linkedin\.com$/i.test(parsed.hostname)) return null;
  const pathMatch = parsed.pathname.match(/\/jobs\/view\/(?:[^/]*-)?(\d+)/i);
  if (pathMatch) return pathMatch[1];
  const paramId = parsed.searchParams.get('currentJobId');
  if (paramId && /^\d+$/.test(paramId)) return paramId;
  return null;
}

export function parseLinkedInGuestHtml(html) {
  const titleMatch = html.match(/<h2[^>]*class="[^"]*top-card-layout__title[^"]*"[^>]*>([\s\S]*?)<\/h2>/i)
    ?? html.match(/<h1[^>]*class="[^"]*top-card-layout__title[^"]*"[^>]*>([\s\S]*?)<\/h1>/i);
  const companyMatch = html.match(/<a[^>]*class="[^"]*topcard__org-name-link[^"]*"[^>]*>([\s\S]*?)<\/a>/i)
    ?? html.match(/<span[^>]*class="[^"]*topcard__flavor[^"]*"[^>]*>([\s\S]*?)<\/span>/i);
  const locationMatch = html.match(/<span[^>]*class="[^"]*topcard__flavor--bullet[^"]*"[^>]*>([\s\S]*?)<\/span>/i);
  const descMatch = html.match(/<div[^>]*class="[^"]*show-more-less-html__markup[^"]*"[^>]*>([\s\S]*?)<\/div>/i)
    ?? html.match(/<section[^>]*class="[^"]*show-more-less-html[^"]*"[^>]*>([\s\S]*?)<\/section>/i);

  const role = titleMatch ? htmlToCleanText(titleMatch[1]).replace(/\s+/g, ' ').trim() : '';
  const company = companyMatch ? htmlToCleanText(companyMatch[1]).replace(/\s+/g, ' ').trim() : '';
  const location = locationMatch ? htmlToCleanText(locationMatch[1]).replace(/\s+/g, ' ').trim() : '';
  const jobDescription = descMatch ? htmlToCleanText(descMatch[1]) : '';

  const recruiterBlock = html.match(/<div[^>]*class="[^"]*message-the-recruiter[^"]*"[^>]*>([\s\S]*?)<\/div>\s*<\/div>/i)
    ?? html.match(/<section[^>]*class="[^"]*message-the-recruiter[^"]*"[^>]*>([\s\S]*?)<\/section>/i);
  let hiringContact = null;
  if (recruiterBlock) {
    const blockHtml = recruiterBlock[1];
    const rName = blockHtml.match(/<h3[^>]*class="[^"]*base-main-card__title[^"]*"[^>]*>([\s\S]*?)<\/h3>/i);
    const rRole = blockHtml.match(/<h4[^>]*class="[^"]*base-main-card__subtitle[^"]*"[^>]*>([\s\S]*?)<\/h4>/i);
    const rUrl = blockHtml.match(/href="(https?:\/\/(?:[a-z]{2,3}\.)?linkedin\.com\/in\/[^"?#]+)/i);
    const name = rName ? htmlToCleanText(rName[1]).replace(/\s+/g, ' ').trim() : '';
    const title = rRole ? htmlToCleanText(rRole[1]).replace(/\s+/g, ' ').trim() : '';
    const linkedinUrl = rUrl ? rUrl[1].trim() : '';
    if (name || linkedinUrl) {
      hiringContact = {
        ...(name ? { name } : {}),
        ...(title ? { role: title } : {}),
        ...(linkedinUrl ? { linkedinUrl } : {}),
      };
    }
  }
  if (!hiringContact) {
    hiringContact = extractHiringContactFromJd(jobDescription);
  }

  if (!role && !jobDescription) return null;
  return { company, role, location, jobDescription, hiringContact };
}

function collectJobPostings(node, out = []) {
  if (!node || typeof node !== 'object') return out;
  if (Array.isArray(node)) {
    for (const item of node) collectJobPostings(item, out);
    return out;
  }
  const types = Array.isArray(node['@type']) ? node['@type'] : [node['@type']];
  if (types.some((t) => typeof t === 'string' && t.toLowerCase() === 'jobposting')) {
    out.push(node);
  }
  if (Array.isArray(node['@graph'])) collectJobPostings(node['@graph'], out);
  return out;
}

function formatJsonLdLocation(posting) {
  const parts = [];
  const locs = Array.isArray(posting.jobLocation)
    ? posting.jobLocation
    : posting.jobLocation
      ? [posting.jobLocation]
      : [];
  for (const loc of locs) {
    const addr = loc?.address;
    if (typeof addr === 'string') {
      parts.push(addr);
    } else if (addr && typeof addr === 'object') {
      const piece = [addr.addressLocality, addr.addressRegion, addr.addressCountry]
        .filter((v) => typeof v === 'string' && v.trim())
        .join(', ');
      if (piece) parts.push(piece);
    }
  }
  if (typeof posting.jobLocationType === 'string' && /telecommute|remote/i.test(posting.jobLocationType)) {
    parts.push('Remote');
  }
  return [...new Set(parts)].join(' · ').slice(0, 120);
}

export function parseJsonLdJobPosting(html) {
  const scripts = [...String(html ?? '').matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];
  for (const match of scripts) {
    try {
      const parsed = JSON.parse(match[1].trim());
      const postings = collectJobPostings(parsed);
      const first = postings[0];
      if (!first) continue;
      const role = decodeHtmlEntities(String(first.title ?? '')).trim();
      const org = first.hiringOrganization;
      const company = decodeHtmlEntities(
        typeof org === 'string' ? org : String(org?.name ?? ''),
      ).trim();
      const location = formatJsonLdLocation(first);
      const jobDescription = htmlToCleanText(String(first.description ?? ''));
      if (role || jobDescription) {
        return { company, role, location, jobDescription };
      }
    } catch {
      // Ignore malformed JSON-LD script blocks
    }
  }
  return null;
}

function extractMetaHints(html) {
  const titleMatch = html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i)
    ?? html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const siteMatch = html.match(/<meta[^>]+property=["']og:site_name["'][^>]+content=["']([^"']+)["']/i);
  return {
    title: titleMatch ? decodeHtmlEntities(titleMatch[1]).replace(/\s+/g, ' ').trim() : '',
    siteName: siteMatch ? decodeHtmlEntities(siteMatch[1]).replace(/\s+/g, ' ').trim() : '',
  };
}

async function fetchHtml(url, fetchImpl = fetch) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const response = await fetchImpl(url, {
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9,de;q=0.8',
      },
    });
    if (!response.ok) return { ok: false, status: response.status, html: '' };
    const html = await response.text();
    return { ok: true, status: response.status, html };
  } catch {
    return { ok: false, status: 0, html: '' };
  } finally {
    clearTimeout(timer);
  }
}

async function extractWithLocalAi({ pageText, url, hints, partial, env = process.env }) {
  const configuredBase = env.OPENAI_BASE_URL?.trim();
  const configuredKey = env.OPENAI_API_KEY?.trim();
  const baseURL = configuredBase || (configuredKey ? 'https://api.openai.com/v1' : DEFAULT_LOCAL_BASE_URL);
  const localProvider = isLocalBaseUrl(baseURL);
  const apiKey = configuredKey || (localProvider ? 'ollama' : '');
  if (!apiKey) return null;

  const model = env.CAREER_RESUME_MODEL?.trim() || (localProvider ? DEFAULT_LOCAL_MODEL : DEFAULT_CLOUD_MODEL);
  const client = new OpenAI({
    apiKey,
    baseURL,
    timeout: localProvider ? 90_000 : 25_000,
    maxRetries: 0,
  });

  const systemPrompt = [
    'Extract structured job posting details from the provided webpage text.',
    'Return ONLY a valid JSON object with keys: "company", "role", "location", "jobDescription".',
    'Rules:',
    '- Never invent facts not present in the webpage text.',
    '- Keep "jobDescription" faithful and complete (responsibilities, requirements, benefits), removing website navigation/cookie/footer noise.',
    '- Use empty string "" for any field not found.',
  ].join('\n');

  const userPrompt = [
    `URL: ${url}`,
    hints.title ? `Page title: ${hints.title}` : '',
    hints.siteName ? `Site name: ${hints.siteName}` : '',
    partial?.company ? `Deterministic company hint: ${partial.company}` : '',
    partial?.role ? `Deterministic role hint: ${partial.role}` : '',
    partial?.location ? `Deterministic location hint: ${partial.location}` : '',
    '',
    'Webpage text:',
    pageText.slice(0, 12_000),
  ].filter(Boolean).join('\n');

  try {
    const response = await client.chat.completions.create({
      model,
      temperature: 0.1,
      max_tokens: 2200,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
    });
    const raw = (response.choices?.[0]?.message?.content ?? '')
      .replace(/<think>[\s\S]*?<\/think>/gi, '')
      .trim();
    const jsonMatch = raw.match(/\{[\s\S]*\}/);
    if (!jsonMatch) return null;
    const parsed = JSON.parse(jsonMatch[0]);
    return {
      company: String(parsed.company ?? partial?.company ?? '').trim().slice(0, 160),
      role: String(parsed.role ?? partial?.role ?? '').trim().slice(0, 160),
      location: String(parsed.location ?? partial?.location ?? '').trim().slice(0, 120),
      jobDescription: String(parsed.jobDescription ?? partial?.jobDescription ?? '').trim().slice(0, 50_000),
      model,
    };
  } catch {
    return null;
  }
}

export async function importJobFromUrl({
  url,
  env = process.env,
  fetchImpl = fetch,
  aiExtract = extractWithLocalAi,
}) {
  const parsed = assertSafePublicUrl(url);
  const canonicalUrl = parsed.toString();

  // 1. LinkedIn public guest posting endpoint (deterministic, avoids login wall)
  const linkedInId = extractLinkedInJobId(parsed);
  if (linkedInId) {
    const guestUrl = `https://www.linkedin.com/jobs-guest/jobs/api/jobPosting/${linkedInId}`;
    const guestRes = await fetchHtml(guestUrl, fetchImpl);
    if (guestRes.ok && guestRes.html) {
      const li = parseLinkedInGuestHtml(guestRes.html);
      if (li && li.company && li.role && li.jobDescription.length >= 80) {
        return {
          method: 'linkedin-guest',
          extracted: {
            company: li.company.slice(0, 160),
            role: li.role.slice(0, 160),
            location: li.location.slice(0, 120),
            jobDescription: li.jobDescription.slice(0, 50_000),
            sourceUrl: `https://www.linkedin.com/jobs/view/${linkedInId}/`,
            ...(li.hiringContact ? { hiringContact: li.hiringContact } : {}),
          },
        };
      }
    }
  }

  // 2. Fetch the target URL directly
  const pageRes = await fetchHtml(canonicalUrl, fetchImpl);
  if (!pageRes.ok || !pageRes.html) {
    throw serviceError(
      'This site blocked automatic fetching or could not be reached. Paste the job description directly in the form.',
      502,
      'FETCH_BLOCKED',
    );
  }

  // 3. Deterministic JSON-LD schema.org/JobPosting extraction (Greenhouse, Lever, Ashby, Personio, etc.)
  const jsonLd = parseJsonLdJobPosting(pageRes.html);
  if (jsonLd && jsonLd.company && jsonLd.role && jsonLd.jobDescription.length >= 80) {
    return {
      method: 'json-ld',
      extracted: {
        company: jsonLd.company.slice(0, 160),
        role: jsonLd.role.slice(0, 160),
        location: jsonLd.location.slice(0, 120),
        jobDescription: jsonLd.jobDescription.slice(0, 50_000),
        sourceUrl: canonicalUrl,
        ...(extractHiringContactFromJd(jsonLd.jobDescription) ? { hiringContact: extractHiringContactFromJd(jsonLd.jobDescription) } : {}),
      },
    };
  }

  // 4. Local AI extraction from cleaned visible page text (handles custom career pages & partial JSON-LD)
  const hints = extractMetaHints(pageRes.html);
  const pageText = htmlToCleanText(pageRes.html);
  if (pageText.length < 60) {
    throw serviceError(
      'This page looks JavaScript-only or behind a login wall. Paste the job description directly in the form.',
      422,
      'NO_TEXT_EXTRACTED',
    );
  }

  const aiResult = await aiExtract({
    pageText,
    url: canonicalUrl,
    hints,
    partial: jsonLd,
    env,
  });

  if (aiResult && (aiResult.jobDescription || aiResult.role)) {
    return {
      method: 'local-ai',
      model: aiResult.model ?? null,
      extracted: {
        company: aiResult.company || jsonLd?.company || hints.siteName || '',
        role: aiResult.role || jsonLd?.role || hints.title || '',
        location: aiResult.location || jsonLd?.location || '',
        jobDescription: aiResult.jobDescription || jsonLd?.jobDescription || pageText.slice(0, 15_000),
        sourceUrl: canonicalUrl,
      },
    };
  }

  // 5. Fallback to deterministic HTML meta + cleaned text when AI is unavailable
  return {
    method: 'html-meta',
    extracted: {
      company: (jsonLd?.company || hints.siteName || '').slice(0, 160),
      role: (jsonLd?.role || hints.title || '').slice(0, 160),
      location: (jsonLd?.location || '').slice(0, 120),
      jobDescription: (jsonLd?.jobDescription || pageText.slice(0, 15_000)).slice(0, 50_000),
      sourceUrl: canonicalUrl,
    },
  };
}
