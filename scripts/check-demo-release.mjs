import { access, readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT_DIR = fileURLToPath(new URL('..', import.meta.url));
const DIST_DEMO_DIR = path.join(ROOT_DIR, 'dist-demo');

export const FORBIDDEN_PERSONAL_PATTERNS = [
  '/api/applications',
  '/api/profile',
  '/api/pdf/text',
  'node:sqlite',
  '127.0.0.1:4190',
  'localhost:4190',
  'SqliteStorageRepository',
  'HttpStorageAdapter',
  'HttpEvaluationRepository',
  '/evaluations',
  'CAREER_INTELLIGENCE_DATA_DIR',
  'PRAGMA secure_delete',
];

const PII_PATTERNS = [
  { label: 'local-macos-home-path', regex: /\/Users\/[A-Za-z0-9._-]+/g },
  { label: 'operator-handle', regex: /\brtavaresramos\b/gi },
  { label: 'personal-brazil-cpf', regex: /\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/g },
  { label: 'non-synthetic-email', regex: /\b[a-zA-Z0-9._%+-]+@(?!example\.(?:com|org|net)|demo\.invalid|synthetic\.local)[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,6}\b/g },
];

export const DEMO_SECURITY_HEADERS = {
  'Content-Security-Policy':
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; worker-src 'self' blob:; connect-src 'none'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'X-Frame-Options': 'DENY',
};

const TEXT_EXTENSIONS = new Set(['.html', '.js', '.mjs', '.cjs', '.css', '.json']);

async function listAllFiles(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const nested = await Promise.all(
    entries.map(async (entry) => {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) return listAllFiles(fullPath);
      return entry.isFile() ? [fullPath] : [];
    }),
  );
  return nested.flat();
}

export function parseHeadersFile(raw) {
  const parsed = {};
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#') || trimmed.startsWith('/')) continue;
    const sep = trimmed.indexOf(':');
    if (sep <= 0) continue;
    parsed[trimmed.slice(0, sep).trim().toLowerCase()] = trimmed.slice(sep + 1).trim();
  }
  return parsed;
}

function parseCspDirectives(csp) {
  const directives = new Map();
  for (const part of csp.split(';')) {
    const tokens = part.trim().split(/\s+/).filter(Boolean);
    if (tokens.length === 0) continue;
    const name = tokens[0].toLowerCase();
    if (!directives.has(name)) {
      directives.set(name, tokens.slice(1));
    }
  }
  return directives;
}

export function validateSecurityHeaders(headers) {
  const normalized = {};
  for (const [key, value] of Object.entries(headers ?? {})) {
    normalized[key.trim().toLowerCase()] = typeof value === 'string' ? value.trim() : value;
  }

  const errors = [];
  const csp = normalized['content-security-policy'] ?? '';
  if (!csp) errors.push('Missing Content-Security-Policy header');
  if (csp.toLowerCase().includes('unsafe-eval')) errors.push('CSP must not allow unsafe-eval');
  for (const directive of ["default-src 'self'", "object-src 'none'", "frame-ancestors 'none'", "connect-src 'none'"]) {
    if (csp && !csp.includes(directive)) errors.push(`CSP missing required directive: ${directive}`);
  }
  if (csp) {
    const directives = parseCspDirectives(csp);
    const scriptSrc = directives.get('script-src');
    if (!scriptSrc || !scriptSrc.some((token) => token.toLowerCase() === "'self'")) {
      errors.push("CSP missing required directive: script-src 'self'");
    }
    if (scriptSrc?.some((token) => token.toLowerCase() === "'unsafe-inline'")) {
      errors.push("CSP script-src must not allow 'unsafe-inline'");
    }
  }
  if (normalized['x-content-type-options'] !== 'nosniff') errors.push('X-Content-Type-Options must be "nosniff"');
  if (normalized['referrer-policy'] !== 'no-referrer') errors.push('Referrer-Policy must be "no-referrer"');
  if (normalized['x-frame-options'] !== 'DENY') errors.push('X-Frame-Options must be "DENY"');
  return errors;
}

async function runChecks() {
  const findings = [];
  let files;
  try {
    files = await listAllFiles(DIST_DEMO_DIR);
  } catch (error) {
    console.error(`[check:demo-release] FAIL — dist-demo missing (${error.code ?? 'UNKNOWN'})`);
    process.exit(1);
  }

  try {
    await access(path.join(DIST_DEMO_DIR, 'index.html'));
    console.log('[check:demo-release] PASS · entrypoint: dist-demo/index.html present');
  } catch {
    findings.push('entrypoint: dist-demo/index.html missing (promote demo.html to index.html before public upload)');
  }

  const sourcemaps = files.filter((file) => file.endsWith('.map')).map((file) => path.relative(ROOT_DIR, file));
  if (sourcemaps.length === 0) {
    console.log('[check:demo-release] PASS · sourcemaps: 0 .map files in dist-demo/');
  } else {
    findings.push(`sourcemaps: found ${sourcemaps.length} .map file(s) in dist-demo/ (${sourcemaps.join(', ')})`);
  }

  const textFiles = files.filter((file) => TEXT_EXTENSIONS.has(path.extname(file)));
  let personalHits = 0;
  let piiHits = 0;
  for (const file of textFiles) {
    const content = await readFile(file, 'utf8');
    const relPath = path.relative(ROOT_DIR, file);
    for (const pattern of FORBIDDEN_PERSONAL_PATTERNS) {
      if (content.includes(pattern)) {
        personalHits += 1;
        findings.push(`personal-route: ${relPath} matched "${pattern}"`);
      }
    }
    for (const { label, regex } of PII_PATTERNS) {
      const matches = content.match(regex);
      if (matches?.length) {
        piiHits += matches.length;
        findings.push(`pii-scan: ${relPath} matched ${label} (${matches.length} occurrence(s))`);
      }
    }
  }
  if (personalHits === 0) console.log(`[check:demo-release] PASS · personal-routes: 0 hits across ${textFiles.length} files`);
  if (piiHits === 0) console.log(`[check:demo-release] PASS · pii-scan: 0 hits across ${textFiles.length} files`);

  let headersToCheck = DEMO_SECURITY_HEADERS;
  let headersSource = 'contract (DEMO_SECURITY_HEADERS)';
  const headersPath = path.join(DIST_DEMO_DIR, '_headers');
  try {
    const rawHeaders = await readFile(headersPath, 'utf8');
    headersToCheck = parseHeadersFile(rawHeaders);
    headersSource = 'dist-demo/_headers';
  } catch {
    // Fallback validates the versioned release header contract until DEC-S2-02 host config is emitted.
  }

  const headerErrors = validateSecurityHeaders(headersToCheck);
  if (headerErrors.length === 0) {
    console.log(`[check:demo-release] PASS · security-headers (${headersSource}): CSP (script-src 'self', no unsafe-eval/script unsafe-inline), nosniff, no-referrer, DENY`);
  } else {
    for (const err of headerErrors) findings.push(`security-headers (${headersSource}): ${err}`);
  }

  if (findings.length > 0) {
    console.error(`[check:demo-release] BLOCKED — ${findings.length} release gate violation(s):`);
    for (const item of findings) console.error(`  - ${item}`);
    process.exit(1);
  }
  console.log('[check:demo-release] READY — all automated Demo release readiness checks passed (human gate still required).');
}

const isCliEntrypoint =
  Boolean(process.argv[1]) && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isCliEntrypoint) {
  await runChecks();
}
