import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { createBffServer } from '../../server/bff.mjs';
import { SqliteStorageRepository } from '../../server/db.mjs';
import { createAllowlistLogger } from '../../server/logger.mjs';
import { extractPdf } from '../../src/domain/pdf/extract.ts';
import { jobDescription, syntheticCv } from '../grader-fixtures.mjs';

const playwrightModule = process.env.CI_PLAYWRIGHT_TEST_MODULE;
const { chromium, expect } = await import(playwrightModule || 'playwright/test');
const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const personalBuild = resolve(root, 'dist');
const demoBuild = resolve(root, 'dist-demo');
const chromePath = process.env.CI_CHROME_EXECUTABLE || undefined;

class BlockedBinaryDataFactory {
  async fetch() { throw new Error('blocked'); }
}

async function readDownloadBytes(download) {
  const path = await download.path();
  assert.ok(path, 'Download deve gerar arquivo temporário legível');
  return readFileSync(path);
}

async function assertPreparationFlow(page, { expectedInitialEvents, testRepeatAfterReload }) {
  const timeline = page.getByRole('list', { name: 'Histórico de etapas da vaga' });
  await expect(timeline.getByRole('listitem')).toHaveCount(expectedInitialEvents);
  await expect(page.getByRole('button', { name: 'Confirmar candidatura enviada' })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Análise dos documentos gerados' })).toHaveCount(0);

  await page.getByRole('button', { name: 'Preparar documentos' }).click();
  await expect(page.getByRole('heading', { name: 'Análise dos documentos gerados' })).toBeFocused();
  await expect(page.getByRole('region', { name: 'Pontuação por critério' }).getByRole('progressbar')).toHaveCount(5);

  await page.getByRole('button', { name: 'Currículo e itens para revisar' }).click();
  await expect(page.getByText(/Origem:/).first()).toBeVisible();

  const mdDownloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Baixar currículo em Markdown' }).click();
  const mdDownload = await mdDownloadPromise;
  assert.equal(mdDownload.suggestedFilename(), 'curriculo.md');
  const mdText = (await readDownloadBytes(mdDownload)).toString('utf8');
  assert.ok(mdText.startsWith('# Currículo\n\n'));
  assert.ok(mdText.includes('Experiência'));

  await expect(page.getByText(/Primeiro download em/)).toBeVisible();
  await expect(timeline.getByRole('listitem')).toHaveCount(expectedInitialEvents + 1);
  await expect(page.getByRole('button', { name: 'Confirmar candidatura enviada' })).toBeVisible();

  const pdfDownloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Baixar currículo em PDF' }).click();
  const pdfDownload = await pdfDownloadPromise;
  assert.equal(pdfDownload.suggestedFilename(), 'curriculo.pdf');
  const pdfBytes = await readDownloadBytes(pdfDownload);
  assert.equal(pdfBytes.subarray(0, 5).toString('ascii'), '%PDF-');
  const extracted = await extractPdf(new Uint8Array(pdfBytes), getDocument, BlockedBinaryDataFactory);
  assert.ok('result' in extracted, `PDF deve ser legível: ${JSON.stringify(extracted)}`);
  assert.match(extracted.result.text, /Pessoa Sintetica/);
  await expect(page.getByRole('button', { name: 'Baixar carta de apresentação em PDF' })).toHaveCount(0);
  await expect(timeline.getByRole('listitem')).toHaveCount(expectedInitialEvents + 1);

  await page.reload();
  await expect(page.getByText(/Primeiro download em/)).toBeVisible();
  await expect(timeline.getByRole('listitem')).toHaveCount(expectedInitialEvents + 1);
  await page.getByRole('button', { name: 'Confirmar candidatura enviada' }).click();
  await expect(page.getByText(/Envio registrado no histórico da vaga em/)).toBeFocused();
  await expect(timeline.getByRole('listitem')).toHaveCount(expectedInitialEvents + 2);
  await expect(page.getByRole('button', { name: 'Confirmar candidatura enviada' })).toHaveCount(0);

  await page.reload();
  await expect(page.getByText(/Envio registrado no histórico da vaga em/)).toBeVisible();
  await expect(timeline.getByRole('listitem')).toHaveCount(expectedInitialEvents + 2);

  if (testRepeatAfterReload) {
    await page.getByRole('button', { name: 'Preparar documentos' }).click();
    const repeatPdfPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Baixar currículo em PDF' }).click();
    await repeatPdfPromise;
    await expect(timeline.getByRole('listitem')).toHaveCount(expectedInitialEvents + 2);
  }
}

async function runPersonal(browser) {
  const dataDir = mkdtempSync(join(tmpdir(), 'career-t018-personal.'));
  const logs = [];
  let repository;
  let bff;
  try {
    repository = new SqliteStorageRepository({ dataDir });
    const job = repository.createApplication({
      company: 'Estação Atlântica',
      role: 'Engenheira de Software Sênior',
      jobDescription,
      status: 'Em preparo',
    });
    const saved = repository.profiles.change({
      type: 'document', kind: 'cv', title: 'Currículo base pt-BR', text: syntheticCv,
    });
    repository.profiles.change({ type: 'activate', id: saved.documents[0].id });
    repository.profiles.change({
      type: 'save',
      profile: repository.profiles.read().profile,
      evidence: 'Otimização de aplicações TypeScript e PostgreSQL com foco em acessibilidade e padrões de qualidade.',
    });

    bff = createBffServer({ repository, port: 0, logger: createAllowlistLogger(line => logs.push(line)) });
    const { port } = await bff.listen();
    const origin = `http://127.0.0.1:${port}`;

    const premature = await fetch(`${origin}/api/applications/${job.id}/preparation`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin },
      body: JSON.stringify({ action: 'confirm' }),
    });
    assert.equal(premature.status, 409);
    assert.equal(repository.getApplication(job.id).status, 'Em preparo');

    const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
    const errors = [];
    await context.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin) return route.abort();
      if (url.pathname.startsWith('/api/')) return route.continue();
      const file = resolve(personalBuild, `.${url.pathname}`);
      return file.startsWith(`${personalBuild}/`) && statSync(file, { throwIfNoEntry: false })?.isFile()
        ? route.fulfill({ path: file })
        : route.fulfill({ status: 404 });
    });

    const page = await context.newPage();
    page.on('pageerror', err => errors.push(err.message));
    await page.goto(`${origin}/index.html#/vagas/${job.id}`);

    const prepUrl = '**/api/applications/*/preparation';
    const failOnce = route => route.fulfill({ status: 503, json: { error: 'Falha sintética.' } });
    await page.route(prepUrl, failOnce);
    await page.getByRole('button', { name: 'Preparar documentos' }).click();
    const failedDl = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Baixar currículo em Markdown' }).click();
    await failedDl;
    await expect(page.getByRole('status').filter({ hasText: /não foi possível registrá-lo/i })).toBeVisible();
    assert.equal(repository.getApplication(job.id).status, 'Em preparo');
    await page.unroute(prepUrl, failOnce);

    await page.reload();
    await assertPreparationFlow(page, {
      expectedInitialEvents: 1,
      testRepeatAfterReload: true,
    });

    const finalJob = repository.getApplication(job.id);
    assert.equal(finalJob.status, 'Aplicado');
    assert.ok(finalJob.downloadedAt);
    assert.ok(finalJob.appliedAt >= finalJob.downloadedAt);
    assert.deepEqual(finalJob.statusEvents.map(e => e.toStatus), ['Em preparo', 'Aguardando confirmação', 'Aplicado']);
    assert.deepEqual(errors, []);
    await context.close();
    return { status: finalJob.status, events: finalJob.statusEvents.length, logs: logs.length };
  } finally {
    if (bff) await bff.close();
    repository?.close();
    rmSync(dataDir, { recursive: true, force: true });
  }
}

async function runDemo(browser) {
  const origin = 'http://localhost';
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
  const denied = [];
  const errors = [];
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin || url.pathname.startsWith('/api/')) {
      denied.push(url.href);
      return route.abort();
    }
    const file = resolve(demoBuild, `.${url.pathname}`);
    return file.startsWith(`${demoBuild}/`) && statSync(file, { throwIfNoEntry: false })?.isFile()
      ? route.fulfill({ path: file })
      : route.fulfill({ status: 404 });
  });

  const page = await context.newPage();
  page.on('pageerror', err => errors.push(err.message));
  await page.goto(`${origin}/demo.html#/documentos`);

  await page.getByRole('button', { name: 'Add a resume or cover letter' }).click();
  const modal = page.getByRole('dialog');
  await modal.getByLabel('Título').fill('Currículo Demo pt-BR');
  await modal.getByLabel('Texto do documento').fill(syntheticCv);
  await modal.getByRole('button', { name: 'Salvar versão' }).click();
  await expect(modal).toBeHidden();

  await page.evaluate(() => { window.location.hash = '#/vagas/demo-job-02'; });
  await assertPreparationFlow(page, {
    expectedInitialEvents: 2,
    testRepeatAfterReload: false,
  });
  assert.deepEqual(denied, []);
  assert.deepEqual(errors, []);
  await context.close();
  return { deniedRequests: denied.length, pageErrors: errors.length };
}

const browser = await chromium.launch({ executablePath: chromePath });
try {
  const personal = await runPersonal(browser);
  const demo = await runDemo(browser);
  console.log(JSON.stringify({ chrome: browser.version(), personal, demo }));
} finally {
  await browser.close();
}
