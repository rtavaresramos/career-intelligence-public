/**
 * LinkedIn -> Career Intelligence via assisted capture.
 *
 * Personal, human-in-the-loop use only: the script opens a persistent headed
 * Chromium profile. On the first run you sign in yourself; later runs reuse that
 * local profile. It performs a normal job search in the UI, opens a small number
 * of results and saves them through POST /api/applications as assistedCapture.
 *
 * Boundaries: no captcha solving, no stealth flags, no proxy rotation, no
 * credential storage in this repository, no scheduled/bulk scraping. Review
 * the LinkedIn terms before turning this into a recurring automation.
 *
 * Requires Playwright installed locally (this repo does not declare it):
 *   npm install --no-save playwright
 *
 * Usage:
 *   node scripts/linkedin-assisted-import.mjs --keywords "Vue Frontend" --location Berlin --max 5
 *   node scripts/linkedin-assisted-import.mjs --dry-run --keywords "Vue Frontend" --max 3
 */
import { chromium } from 'playwright';
import { homedir } from 'node:os';
import { join } from 'node:path';
import process from 'node:process';

const DEFAULT_BFF = 'http://localhost:4190';
const DEFAULT_PROFILE = join(homedir(), '.local', 'share', 'career-intelligence', 'linkedin-profile');
const SEARCH = 'https://www.linkedin.com/jobs/search/?keywords={keywords}&location={location}';
const MAX_JOBS = 5;

function parseArgs(argv) {
  const options = { keywords: 'Vue Frontend', location: 'Berlin', max: MAX_JOBS, dryRun: false };
  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (token === '--dry-run') options.dryRun = true;
    if (token === '--keywords' || token === '--location' || token === '--max') {
      const value = argv[index + 1];
      if (!value || value.startsWith('--')) throw new Error(`Missing value for ${token}`);
      options[token.slice(2)] = token === '--max' ? Number(value) : value;
      index += 1;
    }
  }
  if (!Number.isInteger(options.max) || options.max < 1 || options.max > 10) {
    throw new Error('--max must be an integer between 1 and 10');
  }
  if (!options.keywords.trim()) throw new Error('--keywords cannot be empty');
  return options;
}

function waitForEnter() {
  return new Promise((resolve) => process.stdin.once('data', resolve));
}

async function isSignedIn(page) {
  return page.getByRole('link', { name: /My Network/ }).count().then((count) => count > 0);
}

async function ensureSignedIn(page, url) {
  if (await isSignedIn(page)) return;
  console.log('Entre na sua conta LinkedIn na janela do Chrome que abriu e pressione Enter aqui.');
  await waitForEnter();
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.body?.innerText?.includes('My Network'), null, { timeout: 30000 });
}

function searchUrl({ keywords, location }) {
  return SEARCH.replace('{keywords}', encodeURIComponent(keywords)).replace('{location}', encodeURIComponent(location));
}

async function cardLabels(page) {
  const labels = await page.locator('button[aria-label]').evaluateAll((buttons) => buttons
    .map((button) => button.getAttribute('aria-label') || '')
    .filter((label) => /^Dismiss .+ job$/.test(label))
    .map((label) => label.replace(/^Dismiss /, '').replace(/ job$/, '')));
  return [...new Set(labels)];
}

async function readSelectedJob(page) {
  return page.evaluate(() => {
    const url = location.href;
    const id = url.match(/currentJobId=(\d+)/)?.[1] || url.match(/\/jobs\/view\/(\d+)/)?.[1] || null;
    const body = document.body.innerText;
    const start = body.indexOf('Get job alerts for this search');
    const tail = start < 0 ? '' : body.slice(start);
    const endMatch = tail.match(/\n(?:Easy Apply|Apply)\n/);
    const lines = (start < 0 ? '' : tail.slice(0, endMatch?.index ?? 600))
      .split('\n').map((line) => line.trim()).filter(Boolean);
    const meta = (lines[3] || '').split(' · ').map((part) => part.trim());
    const description = document.querySelector('[data-testid="expandable-text-box"]')?.innerText?.trim() || '';
    const company = lines[1] || '';
    const role = lines[2] || '';
    if (!id || !company || !role || !description) return null;
    return {
      company,
      role,
      location: meta[0] || '',
      description,
      sourceUrl: `https://www.linkedin.com/jobs/view/${id}/`,
    };
  });
}

async function existingSources(bff) {
  const response = await fetch(`${bff}/api/applications`);
  if (!response.ok) throw new Error(`GET /api/applications -> ${response.status}`);
  const body = await response.json();
  return new Set((body.applications || []).map((job) => job.sourceUrl).filter(Boolean));
}

async function saveJob(bff, job) {
  const payload = {
    company: job.company.slice(0, 160),
    role: job.role.slice(0, 160),
    jobDescription: job.description.slice(0, 50_000),
    location: job.location.slice(0, 160) || undefined,
    status: 'Para avaliar',
    assistedCapture: true,
    sourceUrl: job.sourceUrl,
  };
  const response = await fetch(`${bff}/api/applications`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!response.ok) throw new Error(`POST /api/applications -> ${response.status}: ${(await response.text()).slice(0, 200)}`);
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const url = searchUrl(options);
  const bff = process.env.CI_BFF_URL || DEFAULT_BFF;
  const profile = process.env.CI_LINKEDIN_PROFILE || DEFAULT_PROFILE;
  const known = options.dryRun ? new Set() : await existingSources(bff);
  const context = await chromium.launchPersistentContext(profile, {
    headless: false,
    channel: 'chrome',
    viewport: { width: 1440, height: 900 },
  });
  const page = context.pages()[0] || await context.newPage();
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await ensureSignedIn(page, url);
  await page.waitForFunction(() => document.querySelectorAll('button[aria-label^="Dismiss "]').length > 0, null, { timeout: 20000 });

  const labels = (await cardLabels(page)).slice(0, options.max);
  console.log(`Search: ${options.keywords} / ${options.location}. Cards found: ${labels.length}.`);
  let saved = 0;
  for (const label of labels) {
    const card = page.locator('div[role="button"]').filter({
      has: page.getByRole('button', { name: `Dismiss ${label} job`, exact: true }),
    }).first();
    if (await card.count() !== 1) {
      console.log(`Skipped (card not found): ${label}`);
      continue;
    }
    await card.click();
    await page.waitForSelector('[data-testid="expandable-text-box"]', { timeout: 15000 });
    await page.waitForTimeout(1200);
    const job = await readSelectedJob(page);
    if (!job) {
      console.log(`Skipped (incomplete): ${label}`);
      continue;
    }
    if (job.role.replace(/\s+/g, ' ').trim() !== label.replace(/\s+/g, ' ').trim()) {
      console.log(`Skipped (detail did not match card): ${label}`);
      continue;
    }
    if (known.has(job.sourceUrl)) {
      console.log(`Skipped (already saved): ${job.role}`);
      continue;
    }
    if (options.dryRun) {
      console.log(`DRY RUN: ${job.role} | ${job.company} | ${job.sourceUrl}`);
    } else {
      await saveJob(bff, job);
      known.add(job.sourceUrl);
      saved += 1;
      console.log(`Saved: ${job.role} | ${job.company}`);
    }
    await page.waitForTimeout(1200);
  }
  await context.close();
  console.log(options.dryRun ? 'Dry run complete. Nothing was saved.' : `Done. ${saved} job(s) saved in Para avaliar.`);
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
