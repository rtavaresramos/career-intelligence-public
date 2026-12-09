import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createBffServer } from '../../server/bff.mjs';
import { SqliteStorageRepository } from '../../server/db.mjs';
import { createAllowlistLogger } from '../../server/logger.mjs';
import { jobDescription, syntheticCv } from '../grader-fixtures.mjs';

const playwrightModule = process.env.CI_PLAYWRIGHT_TEST_MODULE;
const { chromium, expect } = await import(playwrightModule || 'playwright/test');
const filename = fileURLToPath(import.meta.url);
const personalBuild = resolve(dirname(filename), '../../dist');
const dataDir = mkdtempSync(join(tmpdir(), 'career-slice-1-qa.'));
const logs = [];
const logger = createAllowlistLogger(line => logs.push(line));
let repository;
let bff;
let browser;

try {
  repository = new SqliteStorageRepository({ dataDir });
  const sentinel = repository.createApplication({
    company: 'Sentinela QA SQLite',
    role: 'Analista QA Pessoal',
    jobDescription,
    status: 'Para avaliar',
  });
  repository.profiles.change({ type: 'document', kind: 'cv', title: 'Currículo QA inicial', text: syntheticCv });
  const originalVersion = repository.profiles.read().documents[0];
  const newVersion = repository.profiles.change({
    type: 'document', kind: 'cv', title: 'Currículo QA revisado',
    text: syntheticCv.replace('TS e React', 'TS, React e PostgreSQL'),
  }).documents.find(document => document.id !== originalVersion.id);
  repository.profiles.change({ type: 'activate', id: newVersion.id });

  bff = createBffServer({ repository, port: 0, logger });
  const { port } = await bff.listen();
  const origin = `http://127.0.0.1:${port}`;
  browser = await chromium.launch({ executablePath: process.env.CI_CHROME_EXECUTABLE || undefined });
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const unexpected = [];
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) {
      unexpected.push(url.href);
      return route.abort();
    }
    if (url.pathname.startsWith('/api/')) return route.continue();
    const path = resolve(personalBuild, `.${url.pathname}`);
    return path.startsWith(`${personalBuild}/`) && statSync(path, { throwIfNoEntry: false })?.isFile()
      ? route.fulfill({ path })
      : route.fulfill({ status: 404 });
  });
  const page = await context.newPage();
  await page.goto(`${origin}/index.html#/vagas/${sentinel.id}`);
  const documents = page.getByRole('combobox', { name: 'Currículo', exact: true });
  await expect(documents).toHaveValue(newVersion.id);
  await expect(page.getByText('Nenhuma análise salva para esta vaga.')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Continuar para descrição da vaga' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Voltar para documentos' })).toHaveCount(0);
  await documents.selectOption(originalVersion.id);
  const analyze = page.getByRole('button', { name: 'Analisar currículo com esta vaga' });
  const dialog = page.getByRole('dialog');
  await analyze.press('Enter');
  await expect(dialog.getByRole('heading', { name: 'Resultado da análise' })).toBeFocused();

  const evaluationUrl = '**/api/applications/*/evaluations';
  const rejectSave = route => route.fulfill({ status: 503, json: { error: 'Falha sintética de gravação.' } });
  await page.route(evaluationUrl, rejectSave);
  await dialog.getByRole('button', { name: 'Salvar análise nesta vaga' }).click();
  await expect(dialog.getByRole('alert').filter({ hasText: 'Falha sintética de gravação.' })).toBeVisible();
  await dialog.getByRole('button', { name: 'Fechar' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(documents).toHaveValue(originalVersion.id);
  await page.unroute(evaluationUrl, rejectSave);

  await analyze.press('Enter');
  await dialog.getByRole('button', { name: 'Salvar análise nesta vaga' }).click();
  await expect(dialog.getByRole('button', { name: 'Análise salva' })).toBeVisible();
  await dialog.getByRole('button', { name: 'Fechar' }).click();

  await documents.selectOption(newVersion.id);
  await analyze.press('Enter');
  await dialog.getByRole('button', { name: 'Salvar análise nesta vaga' }).click();
  await expect(dialog.getByRole('table', { name: 'Notas por critério' })).toBeVisible();
  await dialog.getByRole('button', { name: 'Fechar' }).click();
  await page.reload();
  await analyze.press('Enter');
  await expect(dialog.getByRole('region', { name: 'Resultado da análise' })).toBeVisible();

  const nonPreparationStatuses = ['Em preparo', 'Entrevista', 'Oferta', 'Encerrada', 'Rejeitada'];
  const actions = page.getByRole('button', { name: 'Mais ações da vaga' });
  const timeline = page.getByRole('list', { name: 'Histórico de etapas da vaga' });
  for (const [index, status] of nonPreparationStatuses.entries()) {
    await actions.press('Enter');
    await page.getByRole('menuitem', { name: 'Mover para…' }).press('ArrowRight');
    await page.getByRole('menuitem', { name: status, exact: true }).click();
    await expect(timeline.getByRole('listitem')).toHaveCount(index + 2);
  }
  await page.reload();
  await expect(timeline.getByRole('listitem')).toHaveCount(6);
  assert.deepEqual(unexpected, []);
  const applications = repository.getApplication(sentinel.id);
  assert.deepEqual(applications.statusEvents.map(event => event.toStatus), ['Para avaliar', ...nonPreparationStatuses]);
  const snapshots = repository.evaluations.list(sentinel.id);
  assert.deepEqual(snapshots.map(snapshot => snapshot.documentVersions.cv), [newVersion.id, originalVersion.id]);
  const browserVersion = browser.version();

  await browser.close();
  browser = undefined;
  await bff.close();
  bff = undefined;
  repository.close();
  repository = undefined;
  const demo = spawnSync(process.execPath, [join(dirname(filename), 'slice-1-baseline.mjs')], {
    env: { ...process.env, CI_QA_ABSENT_DEMO_MARKER: sentinel.company },
    encoding: 'utf8',
    timeout: 60_000,
  });
  assert.equal(demo.status, 0, demo.stderr || demo.error?.message);
  repository = new SqliteStorageRepository({ dataDir });
  assert.deepEqual(repository.getApplication(sentinel.id), applications);
  assert.deepEqual(repository.evaluations.list(sentinel.id), snapshots);
  assert.ok(logs.length > 0);
  assert.ok(logs.every(line => !line.includes('contato@exemplo.test') && !line.includes(sentinel.company)));
  console.log(demo.stdout.trim());
  console.log(JSON.stringify({ browserVersion, viewport: '390x844', personalStages: 6, personalSnapshots: snapshots.length, personalSentinelPreserved: true, sanitizedLogEvents: logs.length }));
} finally {
  if (browser) await browser.close();
  if (bff) await bff.close();
  repository?.close();
  rmSync(dataDir, { recursive: true, force: true });
}
