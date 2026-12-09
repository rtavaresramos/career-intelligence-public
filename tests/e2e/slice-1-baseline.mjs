import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { jobDescription, syntheticCv } from '../grader-fixtures.mjs';
import { syntheticPdf } from '../pdf-fixtures.mjs';
import { validateAuditExport } from '../../src/domain/grader/export-report.ts';

const playwrightModule = process.env.CI_PLAYWRIGHT_TEST_MODULE;
const { chromium, expect } = await import(playwrightModule || 'playwright/test');
const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const demoRoot = resolve(root, 'dist-demo');
const origin = 'http://career-demo.test';
const browser = await chromium.launch({
  executablePath: process.env.CI_CHROME_EXECUTABLE || undefined,
});

try {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const denied = [];
  const errors = [];
  await context.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin || url.pathname.startsWith('/api/')) {
      denied.push(url.href);
      await route.abort();
      return;
    }
    const path = resolve(demoRoot, `.${url.pathname}`);
    if (path.startsWith(`${demoRoot}/`) && statSync(path, { throwIfNoEntry: false })?.isFile()) {
      await route.fulfill({ path });
    } else {
      await route.fulfill({ status: 404 });
    }
  });

  const page = await context.newPage();
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(`${origin}/demo.html`);
  const personalMarker = process.env.CI_QA_ABSENT_DEMO_MARKER;
  if (personalMarker) await expect(page.getByText(personalMarker, { exact: true })).toHaveCount(0);
  const addJobButton = page.getByRole('button', { name: 'Add a job', exact: true });
  await addJobButton.click();
  const modal = page.getByRole('dialog');
  await expect(modal).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(modal).toBeHidden();
  await expect(addJobButton).toBeFocused();
  await addJobButton.click();
  await expect(modal).toBeVisible();
  await modal.getByRole('button', { name: 'Cancelar' }).click();
  await expect(modal).toBeHidden();
  await expect(addJobButton).toBeFocused();
  await addJobButton.click();
  await modal.getByLabel('Empresa').fill('Sentinela QA Demo');
  await modal.getByLabel('Cargo', { exact: false }).first().fill('Analista QA Sintético');
  await modal.getByLabel('Descrição da vaga', { exact: false }).fill(jobDescription);
  await modal.getByRole('button', { name: 'Salvar vaga' }).click();
  await expect(modal).toBeHidden();
  await expect(page.getByText('Analista QA Sintético', { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByText('Analista QA Sintético', { exact: true })).toBeVisible();

  await page.getByRole('link', { name: 'Análise de currículo' }).click();
  const documentsHeading = page.getByRole('heading', { name: 'Passo 1 de 2 · Documentos' });
  const descriptionHeading = page.getByRole('heading', { name: 'Passo 2 de 2 · Descrição da vaga' });
  const continueToDescription = page.getByRole('button', { name: 'Continuar para descrição da vaga' });
  const backToDocuments = page.getByRole('button', { name: 'Voltar para documentos' });
  const description = page.getByRole('textbox', { name: 'Descrição da vaga' });
  const document = page.getByRole('textbox', { name: 'Texto do currículo' });
  const analyze = page.getByRole('button', { name: 'Analisar currículo' });

  await expect(documentsHeading).toBeVisible();
  await expect(description).toHaveCount(0);
  await continueToDescription.press('Enter');
  await expect(page.getByRole('alert')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(continueToDescription).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('alert')).toBeFocused();
  await page.getByRole('combobox', { name: 'Currículo', exact: true }).selectOption({ label: 'Colar texto' });
  await document.fill(syntheticCv);
  await continueToDescription.press('Enter');
  await expect(descriptionHeading).toBeFocused();
  await expect(document).toHaveCount(0);
  await description.fill('curta');
  await analyze.press('Enter');
  const validation = page.getByRole('alert').filter({ hasText: /80/ });
  await expect(validation).toBeFocused();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await expect(analyze).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(validation).toBeFocused();
  await backToDocuments.press('Enter');
  await expect(documentsHeading).toBeFocused();
  await expect(document).toHaveValue(syntheticCv);
  await continueToDescription.press('Enter');
  await expect(description).toHaveValue('curta');
  await description.fill('Procuramos um profissional capaz de orientar as operações com experiência ampla.\n- Fotometria');
  await analyze.click();
  await expect(page.getByRole('heading', { name: 'Análise parcial · Sem nota final', exact: true })).toBeFocused();
  await expect(page.getByText('Descrição curta pode reduzir os requisitos encontrados, mas você já pode continuar a análise.')).toBeVisible();
  await expect(description).toHaveValue(/Fotometria/);
  await description.fill(jobDescription);
  await analyze.click();
  await expect(page.getByRole('heading', { name: /de 100/ })).toBeFocused();
  assert.equal(await page.getByRole('progressbar').count(), 5);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);

  await backToDocuments.press('Enter');
  const letter = page.getByRole('combobox', { name: 'Carta de apresentação (opcional)', exact: true });
  await letter.selectOption('paste');
  await page.getByRole('textbox', { name: 'Texto da carta' }).fill('À equipe [Empresa],\nCarta sintética sobre React e TypeScript em processos web.');
  await continueToDescription.press('Enter');
  await page.getByRole('button', { name: 'Analisar currículo e carta' }).press('Enter');
  const result = page.getByRole('region', { name: 'Resultado da análise' });
  await expect(result.getByText('À equipe [Empresa],', { exact: true })).toBeVisible();
  for (const format of ['JSON', 'Markdown']) {
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      result.getByRole('button', { name: 'Baixar em ' + format }).press('Enter'),
    ]);
    const content = readFileSync(await download.path(), 'utf8');
    assert.ok(content.includes('[Empresa]'));
    if (format === 'JSON') assert.equal(validateAuditExport(JSON.parse(content)).ok, true);
  }

  await backToDocuments.press('Enter');
  const cv = page.getByRole('combobox', { name: 'Currículo', exact: true });
  await cv.selectOption('pdf');
  await letter.selectOption('');
  const pdf = page.getByRole('group', { name: 'PDF · Currículo' });
  await pdf.locator('input[type="file"]').setInputFiles({
    name: 'curriculo-escaneado.pdf',
    mimeType: 'application/pdf',
    buffer: syntheticPdf({ scanned: true }),
  });
  await expect(pdf.getByText(/Não encontramos texto neste PDF/)).toBeVisible();
  await continueToDescription.press('Enter');
  await expect(description).toHaveValue(jobDescription);
  await backToDocuments.press('Enter');
  await expect(pdf.getByText('curriculo-escaneado.pdf', { exact: true })).toBeVisible();
  await continueToDescription.press('Enter');
  await analyze.press('Enter');
  await expect(result.getByRole('heading', { name: 'Análise parcial · Sem nota final' })).toBeFocused();
  await result.getByRole('button', { name: 'Colar texto', exact: true }).press('Enter');
  await expect(documentsHeading).toBeFocused();
  await expect(document).toHaveValue(syntheticCv);
  await continueToDescription.press('Enter');
  await expect(description).toHaveValue(jobDescription);
  await analyze.press('Enter');
  await expect(result.getByRole('heading', { name: /de 100/ })).toBeFocused();

  await page.getByRole('link', { name: 'Applications' }).click();
  await page.evaluate(() => localStorage.setItem('qa:outside-demo', 'fora do prefixo'));
  const resetTimes = [];
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const measure = await page.evaluate(async () => {
      const button = [...document.querySelectorAll('button')].find(item => item.textContent.trim() === 'Reset demo');
      localStorage.setItem('ci_demo_v1:qa-reset', 'limpar');
      const start = performance.now();
      button.click();
      while (localStorage.hasOwnProperty('ci_demo_v1:qa-reset') || document.body.textContent.includes('Analista QA Sintético')) {
        if (performance.now() - start >= 2000) return null;
        await new Promise(resolve => requestAnimationFrame(resolve));
      }
      return performance.now() - start;
    });
    assert.notEqual(measure, null, 'A Demo deve limpar a sentinela em até 2 s');
    resetTimes.push(measure);
    assert.equal(await page.evaluate(() => localStorage.getItem('qa:outside-demo')), 'fora do prefixo');
    await expect(page.getByText('Analista QA Sintético', { exact: true })).toHaveCount(0);
  }
  await page.reload();
  await expect(page.getByText('Analista QA Sintético', { exact: true })).toHaveCount(0);
  if (personalMarker) await expect(page.getByText(personalMarker, { exact: true })).toHaveCount(0);
  assert.deepEqual(denied, [], 'A Demo não deve chamar API nem provedores externos');
  assert.deepEqual(errors, [], 'A Demo deve executar sem erros de página');
  console.log(JSON.stringify({ chrome: browser.version(), viewport: '390x844', resetUiMilliseconds: resetTimes, deniedRequests: denied.length }));
} finally {
  await browser.close();
}
