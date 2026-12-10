const ALLOWED_ROUTES = new Set([
  '/api/health',
  '/api/overview',
  '/api/assistant/board',
  '/api/profile',
  '/api/pdf/text',
  '/api/job-sources',
  '/api/preferences',
  '/api/preferences/:id',
  '/api/applications',
  '/api/applications/:id',
  '/api/applications/:id/status',
  '/api/applications/:id/preparation',
  '/api/applications/:id/resume-optimization',
  '/api/applications/:id/evaluations',
  '/api/unknown',
]);

const ALLOWED_METHODS = new Set(['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS', 'UNKNOWN']);

export function normalizeRouteForLog(pathname) {
  if (pathname === '/api/assistant/board') return '/api/assistant/board';
  if (pathname === '/api/pdf/text') return '/api/pdf/text';
  if (pathname === '/api/job-sources') return '/api/job-sources';
  if (pathname === '/api/preferences') return '/api/preferences';
  if (/^\/api\/preferences\/[^/]+$/.test(pathname)) return '/api/preferences/:id';
  if (pathname === '/api/profile') return '/api/profile';
  if (pathname === '/api/health') return '/api/health';
  if (pathname === '/api/overview') return '/api/overview';  if (/^\/api\/applications\/[^/]+\/evaluations$/.test(pathname)) return '/api/applications/:id/evaluations';
  if (pathname === '/api/applications') return '/api/applications';
  if (/^\/api\/applications\/[^/]+\/resume-optimization$/.test(pathname)) return '/api/applications/:id/resume-optimization';
  if (/^\/api\/applications\/[^/]+\/preparation$/.test(pathname)) return '/api/applications/:id/preparation';
  if (/^\/api\/applications\/[^/]+\/status$/.test(pathname)) return '/api/applications/:id/status';
  if (/^\/api\/applications\/[^/]+$/.test(pathname)) return '/api/applications/:id';
  return '/api/unknown';
}

export function createAllowlistLogger(sink = (line) => process.stdout.write(`${line}\n`)) {
  function emit(level, fields = {}) {
    const safeRoute = ALLOWED_ROUTES.has(fields.route) ? fields.route : '/api/unknown';
    const safeMethod = ALLOWED_METHODS.has(fields.method) ? fields.method : 'UNKNOWN';
    const record = {
      ts: new Date().toISOString(),
      level: level === 'warn' || level === 'error' ? level : 'info',
      event: typeof fields.event === 'string' ? fields.event.slice(0, 64) : 'bff_event',
      route: safeRoute,
      method: safeMethod,
      status: Number.isInteger(fields.status) ? fields.status : 0,
      durationMs: Number.isFinite(fields.durationMs) ? Math.max(0, Math.round(fields.durationMs)) : 0,
      code: typeof fields.code === 'string' ? fields.code.slice(0, 64) : 'OK',
    };
    sink(JSON.stringify(record));
    return record;
  }

  return {
    info: (fields) => emit('info', fields),
    warn: (fields) => emit('warn', fields),
    error: (fields) => emit('error', fields),
  };
}
