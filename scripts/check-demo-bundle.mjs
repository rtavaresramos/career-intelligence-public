import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT_DIR = fileURLToPath(new URL('..', import.meta.url));
const DIST_DEMO_DIR = path.join(ROOT_DIR, 'dist-demo');

const FORBIDDEN_PATTERNS = [
  '/api/applications',
  '/api/overview',
  '/api/profile',
  '/api/roadmap',
  '/api/pdf/text',
  'node:sqlite',
  '127.0.0.1:4190',
  'SqliteStorageRepository',
  'HttpStorageAdapter',
  'HttpEvaluationRepository',
  '/evaluations',
  'CAREER_INTELLIGENCE_DATA_DIR',
  'CAREER_INTELLIGENCE_DISCOVERY',
  'server/discovery',
  'boards-api.greenhouse.io',
  'api.lever.co',
  'api.eu.lever.co',
  'api.ashbyhq.com',
  'PRAGMA secure_delete',
];

const INSPECTABLE_EXTENSIONS = new Set([
  '.html',
  '.js',
  '.mjs',
  '.cjs',
  '.css',
  '.map',
  '.json',
]);

async function collectFiles(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const nested = await Promise.all(
    entries.map(async (entry) => {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) return collectFiles(fullPath);
      if (!entry.isFile()) return [];
      return INSPECTABLE_EXTENSIONS.has(path.extname(entry.name)) ? [fullPath] : [];
    }),
  );
  return nested.flat();
}

async function main() {
  let files;
  try {
    files = await collectFiles(DIST_DEMO_DIR);
  } catch (error) {
    console.error(`[check:demo-bundle] dist-demo directory missing: ${error.code ?? 'UNKNOWN'}`);
    process.exit(1);
  }

  if (files.length === 0) {
    console.error('[check:demo-bundle] dist-demo contains no inspectable bundle files.');
    process.exit(1);
  }

  const violations = [];
  for (const file of files) {
    const content = await readFile(file, 'utf8');
    const relPath = path.relative(ROOT_DIR, file);
    for (const pattern of FORBIDDEN_PATTERNS) {
      if (content.includes(pattern)) {
        violations.push({ file: relPath, pattern });
      }
    }
  }

  if (violations.length > 0) {
    console.error('[check:demo-bundle] FAILED — forbidden personal/backend references detected:');
    for (const violation of violations) {
      console.error(`  - ${violation.file}: matched "${violation.pattern}"`);
    }
    process.exit(1);
  }

  console.log(`[check:demo-bundle] PASS — scanned ${files.length} files in dist-demo/ with 0 violations.`);
}

await main();
