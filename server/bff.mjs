import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { isPreparationAction } from '../src/domain/application-preparation.ts';
import { buildOverview } from './overview.mjs';
import jobSources from '../src/domain/job-sources.json' with { type: 'json' };
import { createAllowlistLogger, normalizeRouteForLog } from './logger.mjs';
import { LIMITS } from './validation.mjs';
import { createDiscovery } from './discovery.mjs';
import { readJsonBodyStream } from './json-body.mjs';
import { extractRequestPdf } from './pdf.mjs';
import { PDF_LIMITS } from '../src/domain/pdf/contract.ts';
import { createResumeOptimizer } from './resume-optimization.mjs';
import { summarizeJobDescription } from './jd-summary.mjs';
import { importJobFromUrl } from './job-url-import.mjs';
import { askApplicationAssistant, askBoardAssistant } from './application-assistant.mjs';
import { handleRoadmapRoute } from './roadmap-store.mjs';

const MUTATING_METHODS = new Set(['POST', 'PATCH', 'PUT', 'DELETE']);

export function buildAllowedLoopbackSet(ports = [4190]) {
  const hosts = new Set();
  const origins = new Set();
  for (const port of ports) {
    hosts.add(`127.0.0.1:${port}`);
    hosts.add(`localhost:${port}`);
    hosts.add(`[::1]:${port}`);
    origins.add(`http://127.0.0.1:${port}`);
    origins.add(`http://localhost:${port}`);
    origins.add(`http://[::1]:${port}`);
  }
  return { hosts, origins };
}

function sendJson(response, status, body) {
  if (response.destroyed || response.writableEnded) return;
  response.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
  });
  response.end(JSON.stringify(body));
}

function isAllowedLoopbackHost(hostHeader, allowedHosts) {
  if (!hostHeader || typeof hostHeader !== 'string') return false;
  if (allowedHosts && allowedHosts.size > 0) {
    return allowedHosts.has(hostHeader.toLowerCase());
  }
  return /^(127\.0\.0\.1|localhost|\[::1\]):\d+$/.test(hostHeader.toLowerCase());
}

function extractRefererOrigin(refererHeader) {
  try {
    return new URL(refererHeader).origin.toLowerCase();
  } catch {
    return null;
  }
}

function validateOriginAndHost(request, allowedHosts, allowedOrigins) {
  const hostHeader = request.headers.host;
  if (!isAllowedLoopbackHost(hostHeader, allowedHosts)) {
    return { ok: false, status: 403, code: 'FORBIDDEN_HOST', error: 'Host não autorizado.' };
  }

  const fetchSite = String(request.headers['sec-fetch-site'] ?? '').toLowerCase();
  if (fetchSite && fetchSite !== 'same-origin' && fetchSite !== 'none') {
    return { ok: false, status: 403, code: 'FORBIDDEN_FETCH_SITE', error: 'Origem cross-site bloqueada.' };
  }

  const validOrigins =
    allowedOrigins && allowedOrigins.size > 0
      ? allowedOrigins
      : new Set([`http://${String(hostHeader).toLowerCase()}`]);

  const originHeader = request.headers.origin;
  if (originHeader !== undefined) {
    if (!validOrigins.has(String(originHeader).toLowerCase())) {
      return { ok: false, status: 403, code: 'FORBIDDEN_ORIGIN', error: 'Origem não autorizada.' };
    }
  } else if (MUTATING_METHODS.has(request.method ?? '')) {
    const refererHeader = request.headers.referer;
    if (refererHeader !== undefined) {
      const refererOrigin = extractRefererOrigin(String(refererHeader));
      if (!refererOrigin || !validOrigins.has(refererOrigin)) {
        return { ok: false, status: 403, code: 'FORBIDDEN_REFERER', error: 'Origem referer não autorizada.' };
      }
    }
  }

  return { ok: true };
}

export function createBffHandler(options) {
  const { repository, allowedHosts, allowedOrigins, discovery, searchDiscovery, logger = createAllowlistLogger() } = options;

  const optimizeResume = options.optimizeResume ?? createResumeOptimizer(options);

  return async function handleBffRequest(request, response) {
    const startedAt = performance.now();
    const method = request.method || 'UNKNOWN';
    const parsedUrl = new URL(request.url || '/', 'http://127.0.0.1');
    const pathname = parsedUrl.pathname;
    const route = normalizeRouteForLog(pathname);

    const finish = (status, code, body, level = 'info') => {
      const durationMs = performance.now() - startedAt;
      logger[level]({
        event: 'http_request',
        route,
        method,
        status,
        durationMs,
        code,
      });
      sendJson(response, status, body);
    };

    const guard = validateOriginAndHost(request, allowedHosts, allowedOrigins);
    if (!guard.ok) {
      return finish(guard.status, guard.code, { error: guard.error, code: guard.code }, 'warn');
    }

    try {
      if (pathname === '/api/health' && method === 'GET') {
        return finish(200, 'OK', { ok: true, mode: 'personal', aiAssistEnabled: false });
      }

      if (pathname === '/api/pdf/text' && method === 'POST') {
        try {
          const result = await extractRequestPdf(request);
          return finish(200, 'PDF_EXTRACTED', { result });
        } catch (error) {
          if (!request.complete) {
            request.pause();
            response.setHeader('connection', 'close');
            response.once('finish', () => response.socket?.destroySoon?.());
          }
          throw error;
        }
      }

      if (pathname === '/api/profile' && method === 'GET') {
        return finish(200, 'OK', { state: repository.profiles.read() });
      }

      const originalDocument = pathname.match(/^\/api\/profile\/documents\/([a-f0-9-]{36})\/original\.pdf$/);
      if (originalDocument && method === 'GET') {
        const bytes = repository.profiles.originalPdf(originalDocument[1]);
        if (!bytes) return finish(404, 'DOCUMENT_UNAVAILABLE', { error: 'Original PDF unavailable.' });
        response.writeHead(200, {
          'Content-Type': 'application/pdf',
          'Content-Disposition': 'inline',
          'Content-Length': bytes.length,
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff',
          'Cross-Origin-Resource-Policy': 'same-origin',
        });
        return response.end(bytes);
      }

      if (pathname === '/api/profile' && method === 'POST') {
        const action = await readJsonBodyStream(request, Math.ceil(PDF_LIMITS.bytes / 3) * 4 + 2 * 1024 * 1024);
        const firstProfileSave = discovery && (action?.type === 'save' || action?.type === 'updateSummary') && !repository.profiles.read().profile.targetRole.trim();
        const state = repository.profiles.change(action, () => repository.eraseProfileReferences?.());
        if (firstProfileSave && state.profile.targetRole.trim()) void discovery.run();
        return finish(200, state.cleanupPending ? 'CLEANUP_PENDING' : 'PROFILE_UPDATED', { state });
      }

      if (pathname === '/api/job-sources' && method === 'GET') {
        return finish(200, 'OK', { preferences: repository.listSourcePreferences(), searchableSources: [...new Set([...(searchDiscovery?.sourceIds ?? []), ...(discovery?.sourceIds ?? [])])] });
      }

      if (pathname === '/api/job-sources' && method === 'POST') {
        if (!searchDiscovery?.configured && !discovery?.configured) {
          return finish(409, 'SEARCH_NOT_CONFIGURED', { error: 'Nenhum conector de busca configurado. Para usar a Techmap, configure a chave do RapidAPI e o cargo de busca no servidor.' });
        }
        const profile = repository.profiles.read().profile;
        const searchResults = await searchDiscovery?.run(profile) ?? [];
        const boardResults = await discovery?.run() ?? [];
        return finish(200, 'OK', { results: [...searchResults, ...boardResults] });
      }

      if (pathname === '/api/job-sources' && method === 'PATCH') {
        const payload = await readJsonBodyStream(request);
        if (typeof payload?.enabled !== 'boolean' || !jobSources.some(source => source.id === payload.id)) {
          return finish(400, 'INVALID_SOURCE_PREFERENCE', { error: 'Preferência de fonte inválida.' }, 'warn');
        }
        repository.setSourcePreference(payload.id, payload.enabled);
        return finish(200, 'SOURCE_PREFERENCE_SAVED', { saved: true });
      }

      if (pathname === '/api/preferences') {
        if (method === 'GET') {
          return finish(200, 'OK', { signals: repository.preferences.list() });
        }
        if (method === 'POST') {
          const payload = await readJsonBodyStream(request);
          const signal = repository.preferences.add(payload);
          return finish(201, 'PREFERENCE_SAVED', { signal });
        }
        if (method === 'DELETE') {
          repository.preferences.erase();
          return finish(200, 'PREFERENCES_CLEARED', { cleared: true });
        }
      }

      const preferenceItemMatch = pathname.match(/^\/api\/preferences\/([^/]+)$/);
      if (preferenceItemMatch && method === 'DELETE') {
        repository.preferences.remove(decodeURIComponent(preferenceItemMatch[1]));
        return finish(200, 'PREFERENCE_DELETED', { deleted: true });
      }

      if (pathname === '/api/applications' && method === 'GET') {
        const query = parsedUrl.searchParams.get('q') ?? '';
        if (query.length > LIMITS.queryMax) {
          return finish(400, 'INVALID_QUERY', { error: 'Busca excede 300 caracteres.' }, 'warn');
        }
        const applications = repository.listApplications(query);
        return finish(200, 'OK', { applications });
      }

      if (pathname === '/api/tts' && method === 'POST') {
        const payload = await readJsonBodyStream(request);
        const text = typeof payload?.text === 'string' ? payload.text.trim().slice(0, 6_000) : '';
        if (!text) {
          return finish(400, 'EMPTY_TEXT', { error: 'Text is required for speech.' }, 'warn');
        }
        const lang = payload?.language === 'pt' ? 'pt' : 'en';
        const ollamaRoot = (process.env.OLLAMA_BASE_URL?.trim() || 'http://127.0.0.1:11434').replace(/\/v1\/?$/, '').replace(/\/$/, '');
        const model = process.env.CAREER_TTS_MODEL?.trim() || 'phonon:40m-multilingual';
        const voice = process.env.CAREER_TTS_VOICE?.trim() || (lang === 'pt' ? 'Isadora' : 'Harper');
        const cacheKey = createHash('sha256').update(`${model}|${voice}|${text}`).digest('hex');

        const cachedWav = repository.getCachedTtsAudio?.(cacheKey) ?? null;
        if (cachedWav && cachedWav.length >= 12) {
          response.writeHead(200, {
            'Content-Type': 'audio/wav',
            'Content-Length': String(cachedWav.length),
            'Cache-Control': 'private, max-age=86400',
            'X-TTS-Cache': 'hit',
          });
          response.end(cachedWav);
          log?.info('http_request', { route: '/api/tts', method, status: 200, durationMs: Date.now() - startedAt, code: 'TTS_CACHE_HIT' });
          return;
        }

        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 90_000);
        try {
          const ttsRes = await fetch(`${ollamaRoot}/v1/audio/speech`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ model, voice, input: text, response_format: 'wav' }),
            signal: controller.signal,
          });
          if (!ttsRes.ok) {
            return finish(503, 'TTS_UNAVAILABLE', { error: 'Local neural TTS unavailable.' }, 'warn');
          }
          const wav = Buffer.from(await ttsRes.arrayBuffer());
          if (wav.length < 12 || wav.subarray(0, 4).toString('ascii') !== 'RIFF' || wav.subarray(8, 12).toString('ascii') !== 'WAVE') {
            return finish(503, 'TTS_INVALID_AUDIO', { error: 'Invalid WAV audio from Ollama.' }, 'warn');
          }
          try {
            repository.saveCachedTtsAudio?.({ cacheKey, model, voice, audioWav: wav });
          } catch {
            // Best-effort cache write
          }
          response.writeHead(200, {
            'Content-Type': 'audio/wav',
            'Content-Length': String(wav.length),
            'Cache-Control': 'private, max-age=86400',
            'X-TTS-Cache': 'miss',
          });
          response.end(wav);
          log?.info('http_request', { route: '/api/tts', method, status: 200, durationMs: Date.now() - startedAt, code: 'TTS_GENERATED' });
          return;
        } catch {
          return finish(503, 'TTS_UNAVAILABLE', { error: 'Could not reach local Ollama TTS.' }, 'warn');
        } finally {
          clearTimeout(timer);
        }
      }

      if (pathname === '/api/applications/import-url' && method === 'POST') {
        const payload = await readJsonBodyStream(request);
        const result = await importJobFromUrl({ url: payload?.url });
        return finish(200, 'JOB_URL_IMPORTED', result);
      }

      if (pathname === '/api/applications' && method === 'POST') {
        const payload = await readJsonBodyStream(request);
        const application = repository.createApplication(payload);
        return finish(201, 'CREATED', { application });
      }

      const evaluationsMatch = pathname.match(/^\/api\/applications\/([^/]+)\/evaluations$/);
      if (evaluationsMatch) {
        const id = decodeURIComponent(evaluationsMatch[1]);
        if (method === 'GET') {
          return finish(200, 'OK', { snapshots: repository.evaluations.list(id) });
        }
        if (method === 'POST') {
          const payload = await readJsonBodyStream(request, 4 * 1024 * 1024);
          const snapshot = repository.evaluations.add(id, payload);
          return finish(201, 'EVALUATION_SAVED', { snapshot });
        }
      }

      if (pathname === '/api/assistant/board' && method === 'POST') {
        const body = await readJsonBodyStream(request, 64 * 1024);
        const result = await askBoardAssistant({
          repository,
          message: body?.message ?? '',
          history: Array.isArray(body?.history) ? body.history : [],
        });
        return finish(200, 'OK', result);
      }

      if (pathname === '/api/qa-bank') {
        if (method === 'GET') {
          const applicationId = parsedUrl.searchParams.get('applicationId') || null;
          const company = parsedUrl.searchParams.get('company') || null;
          const scope = parsedUrl.searchParams.get('scope') || null;
          const items = repository.listQaBank({ applicationId, company, scope });
          return finish(200, 'OK', { items });
        }
        if (method === 'POST') {
          const payload = await readJsonBodyStream(request);
          const item = repository.saveQaEntry(payload ?? {});
          return finish(201, 'QA_SAVED', { item });
        }
      }

      const qaItemMatch = pathname.match(/^\/api\/qa-bank\/([^/]+)$/);
      if (qaItemMatch && method === 'DELETE') {
        repository.deleteQaEntry(decodeURIComponent(qaItemMatch[1]));
        return finish(200, 'QA_DELETED', { deleted: true });
      }

      const assistantMatch = pathname.match(/^\/api\/applications\/([^/]+)\/assistant$/);
      if (assistantMatch) {
        const id = decodeURIComponent(assistantMatch[1]);
        const job = repository.getApplication(id);
        if (!job) return finish(404, 'NOT_FOUND', { error: 'Vaga não encontrada.' }, 'warn');
        if (method === 'GET') {
          const messages = repository.listJobChat(id);
          const qaItems = repository.listQaBank({ applicationId: id, company: job.company });
          return finish(200, 'OK', { messages, qaItems });
        }
        if (method === 'POST') {
          const payload = await readJsonBodyStream(request, 12 * 1024 * 1024);
          const result = await askApplicationAssistant({
            repository,
            applicationId: id,
            message: payload?.message ?? '',
            imageDataUrl: payload?.imageDataUrl ?? null,
            style: payload?.style ?? null,
          });
          return finish(200, 'ASSISTANT_REPLIED', result);
        }
        if (method === 'DELETE') {
          repository.clearJobChat(id);
          return finish(200, 'CHAT_CLEARED', { cleared: true });
        }
      }

      const preferenceFitMatch = pathname.match(/^\/api\/applications\/([^/]+)\/preference-fit$/);
      if (preferenceFitMatch && method === 'GET') {
        const id = decodeURIComponent(preferenceFitMatch[1]);
        const job = repository.getApplication(id);
        if (!job) {
          return finish(404, 'NOT_FOUND', { error: 'Vaga não encontrada.' }, 'warn');
        }
        const profile = repository.profiles.read().profile;
        const semanticPosition = repository.embeddings
          ? await repository.embeddings.matchPositionSemantic(job, profile)
          : null;
        return finish(200, 'OK', { semanticPosition });
      }

      const summarizeJdMatch = pathname.match(/^\/api\/applications\/([^/]+)\/summarize-jd$/);
      if (summarizeJdMatch && method === 'POST') {
        const id = decodeURIComponent(summarizeJdMatch[1]);
        const result = await summarizeJobDescription({ repository, id });
        return finish(200, 'JD_SUMMARIZED', result);
      }

      const optimizationMatch = pathname.match(/^\/api\/applications\/([^/]+)\/resume-optimization$/);
      if (optimizationMatch && method === 'POST') {
        const result = await optimizeResume(decodeURIComponent(optimizationMatch[1]));
        return finish(200, 'RESUME_OPTIMIZATION_COMPLETE', result);
      }

      const preparationMatch = pathname.match(/^\/api\/applications\/([^/]+)\/preparation$/);
      if (preparationMatch && method === 'POST') {
        const payload = await readJsonBodyStream(request);
        if (!isPreparationAction(payload?.action)) {
          return finish(400, 'INVALID_PREPARATION_ACTION', { error: 'Ação de preparo inválida.' }, 'warn');
        }
        const application = repository.updatePreparation(decodeURIComponent(preparationMatch[1]), payload.action);
        return finish(200, 'PREPARATION_UPDATED', { application });
      }

      const statusMatch = pathname.match(/^\/api\/applications\/([^/]+)\/status$/);
      if (statusMatch && method === 'POST') {
        const id = decodeURIComponent(statusMatch[1]);
        const payload = await readJsonBodyStream(request);
        const application = repository.moveApplicationStatus(id, payload);
        return finish(200, 'STATUS_UPDATED', { application });
      }

      const itemMatch = pathname.match(/^\/api\/applications\/([^/]+)$/);
      if (itemMatch) {
        const id = decodeURIComponent(itemMatch[1]);

        if (method === 'GET') {
          const application = repository.getApplication(id);
          if (!application) {
            return finish(404, 'NOT_FOUND', { error: 'Vaga não encontrada.' }, 'warn');
          }
          return finish(200, 'OK', { application });
        }

        if (method === 'PATCH') {
          const payload = await readJsonBodyStream(request);
          const application = repository.updateApplication(id, payload);
          return finish(200, 'UPDATED', { application });
        }

        if (method === 'DELETE') {
          repository.deleteApplication(id);
          return finish(200, 'DELETED', { deleted: true });
        }
      }

      if (pathname === '/api/roadmap' && (method === 'GET' || method === 'PUT')) {
        return await handleRoadmapRoute(method, request, repository, readJsonBodyStream, finish);
      }

      if (pathname === '/api/overview' && method === 'GET') {
        const overview = await buildOverview(repository);
        return finish(200, 'OK', { overview, metrics: overview, ...overview });
      }

      return finish(404, 'ROUTE_NOT_FOUND', { error: 'Endpoint não encontrado.' }, 'warn');
    } catch (error) {
      const status = Number.isInteger(error?.status) ? error.status : 500;
      const code = typeof error?.code === 'string' ? error.code : 'INTERNAL_ERROR';
      const safeMessage =
        ((status >= 400 && status < 500) || status === 502) && typeof error?.message === 'string'
          ? error.message
          : 'Erro interno no armazenamento local.';
      const level = status >= 500 ? 'error' : 'warn';
      return finish(status, code, { error: safeMessage, code }, level);
    }
  };
}

export function createBffServer(options) {
  const port = options.port ?? 4190;
  const host = '127.0.0.1';
  const logger = options.logger ?? createAllowlistLogger();
  const { allowedHosts, allowedOrigins } = options;
  const discovery = createDiscovery({ repository: options.repository, adapters: options.discoveryAdapters, logger });
  const searchDiscovery = createDiscovery({ repository: options.repository, adapters: options.searchAdapters, logger });

  const optimizeResume = options.optimizeResume ?? createResumeOptimizer(options);
  const server = createServer((request, response) => {
    const activePort = server.address()?.port ?? port;
    const defaults = buildAllowedLoopbackSet([activePort]);
    const handler = createBffHandler({
      repository: options.repository,
      allowedHosts: allowedHosts ?? defaults.hosts,
      allowedOrigins: allowedOrigins ?? defaults.origins,
      logger, discovery, searchDiscovery, optimizeResume,
    });
    void handler(request, response);
  });

  return {
    server,
    host,
    listen: () =>
      new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(port, host, () => {
          server.removeListener('error', reject);
          discovery.start(options.discoveryIntervalMs);
          const address = server.address();
          resolve({ host: address.address, port: address.port });
        });
      }),
    close: () =>
      new Promise((resolve, reject) => {
        server.close((error) => {
          void Promise.all([discovery.stop(), searchDiscovery.stop()]).then(() => (error ? reject(error) : resolve()), reject);
        });
      }),
  };
}
