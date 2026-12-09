import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PDFDocument } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { renderToStaticMarkup } from 'react-dom/server';
import { CurriculumPreviewContent } from '../src/components/curriculum-preview-content.ts';
import { buildResumeLayout } from '../src/domain/curriculum-layout.ts';
import { paginateCv } from '../src/domain/pdf/cv-pagination.ts';
import { preparedText } from '../src/domain/prepared-documents.ts';
import { buildPreparedPdf } from '../src/domain/prepared-downloads.ts';

class BlockedBinaryDataFactory { async fetch() { throw new Error('blocked'); } }

const cv = {
  kind: 'cv',
  title: 'Currículo',
  parts: [{ text: `Ana Sintética
ana@exemplo.test · Berlim
Resumo
Engenheira sintética verificável.
Experiência
Engenheira Backend 04/2023 – Presente
- Migrei serviços com TypeScript.`, origin: 'Sintético', referenceId: 'cv-sintetico' }],
};

const withText = text => ({ ...cv, parts: [{ ...cv.parts[0], text }] });

const longCv = withText(`Pessoa Sintética Longa
pessoa@exemplo.test
Experiência
${Array.from({ length: 30 }, (_, index) =>
  `Projeto Sintético ${index + 1} 2024\n- Entrega verificável número ${index + 1} com TypeScript e PostgreSQL.`).join('\n')}`);

function asText(html) {
  return html.replace(/<[^>]*>/g, ' ').replace(/\s+/gu, ' ').trim();
}

async function extractPages(bytes) {
  const task = getDocument({
    data: bytes, BinaryDataFactory: BlockedBinaryDataFactory, useWorkerFetch: false,
    useSystemFonts: false, disableFontFace: true, isEvalSupported: false, enableXfa: false,
    stopAtErrors: true, verbosity: 0,
  });
  const pdf = await task.promise;
  const pages = [];
  for (let number = 1; number <= pdf.numPages; number++) {
    const page = await pdf.getPage(number);
    const content = await page.getTextContent();
    pages.push(content.items.filter(item => 'str' in item && item.str.trim()).map(item => item.str.trim()));
    page.cleanup();
  }
  return { count: pdf.numPages, pages };
}

function previewPages(html) {
  const pattern = /<section aria-label="Page (\d+) of (\d+)"[^>]*>([\s\S]*?)<\/section>/gu;
  return [...html.matchAll(pattern)].map(match => ({
    number: Number(match[1]), count: Number(match[2]), text: asText(match[3]),
  }));
}

function render(document) {
  const layout = buildResumeLayout(preparedText(document));
  return { layout, html: renderToStaticMarkup(CurriculumPreviewContent({ layout })) };
}

test('a one-page preview has no artificial page separator or page label', async () => {
  const { layout, html } = render(cv);
  const bytes = await buildPreparedPdf(cv);
  const extracted = await extractPages(bytes);
  assert.equal(extracted.count, 1);
  assert.equal(paginateCv(layout).pageCount, 1);
  assert.equal(previewPages(html).length, 0);
  assert.doesNotMatch(html, /Page \d+ of/u);
  assert.match(asText(html), /· Berlim/u);
  assert.match(html, /role="region"/u);
  assert.match(html, /aria-label="A4 preview of resume"/u);
  assert.doesNotMatch(html, /<main/u);
});

test('a multi-page preview renders one accessible A4 surface per PDF page', async () => {
  const { layout, html } = render(longCv);
  const bytes = await buildPreparedPdf(longCv);
  const pdf = await PDFDocument.load(bytes);
  const extracted = await extractPages(bytes);
  assert.ok(pdf.getPageCount() > 1, 'expected a multi-page PDF');
  const pages = previewPages(html);
  assert.equal(extracted.count, pdf.getPageCount());
  assert.equal(pages.length, pdf.getPageCount());
  assert.equal(paginateCv(layout).pageCount, pdf.getPageCount());
  assert.deepEqual(pages.map(page => page.number), pages.map((_, index) => index + 1));
  for (const page of pages) {
    assert.equal(page.count, pdf.getPageCount());
    assert.match(html, new RegExp(`aria-label="Page ${page.number} of ${page.count}"`, 'u'));
    assert.match(asText(html), new RegExp(`Page ${page.number} of ${page.count}`, 'u'));
  }
  assert.match(html, /role="region"/u);
  assert.match(html, /aria-label="A4 preview of resume"/u);
  assert.doesNotMatch(html, /<main/u);
});

test('a section that fits on one page moves intact from the bottom of the first page', async () => {
  const document = withText([
    'Ana Synthetic',
    'ana@example.test',
    'Summary',
    ...Array.from({ length: 34 }, (_, index) => `Summary line ${index + 1}.`),
    'Additional Skills and Knowledge',
    `Personal strengths: ${'Analytical and problem-solving skills · '.repeat(4)}Teamwork`,
    'Languages',
    'Portuguese – Native',
  ].join('\n'));
  const { html } = render(document);
  const preview = previewPages(html).map(page => page.text);
  const pdf = (await extractPages(await buildPreparedPdf(document))).pages.map(page => page.join(' '));
  for (const pages of [preview, pdf]) {
    assert.equal(pages.length, 2);
    assert.match(pages[0], /Summary line 34\./u);
    assert.doesNotMatch(pages[0], /ADDITIONAL SKILLS AND KNOWLEDGE|Personal strengths/u);
    assert.match(pages[1], /ADDITIONAL SKILLS AND KNOWLEDGE\s+Personal strengths:.*Teamwork\s+LANGUAGES/u);
  }
});

test('every PDF line stays on the same numbered page in the preview', async () => {
  const { html } = render(longCv);
  const extracted = await extractPages(await buildPreparedPdf(longCv));
  const pages = previewPages(html);
  for (let index = 0; index < extracted.pages.length; index++) {
    const pageText = pages[index].text;
    for (const line of extracted.pages[index]) {
      assert.ok(pageText.includes(line), `page ${index + 1} preview missing PDF line: ${line}`);
    }
  }
  assert.match(pages.at(-1).text, /Projeto Sintético 30/u);
});

test('page labels do not interrupt the order of bullets across pages', async () => {
  const { html } = render(longCv);
  const text = asText(html);
  let cursor = -1;
  for (let number = 1; number <= 30; number++) {
    const next = text.indexOf(`Projeto Sintético ${number}`, cursor + 1);
    assert.ok(next > cursor, `out of order: Projeto Sintético ${number}`);
    cursor = next;
    const bullet = text.indexOf(`Entrega verificável número ${number}`, cursor + 1);
    assert.ok(bullet > cursor, `out of order: bullet ${number}`);
    cursor = bullet;
  }
});

test('an unsupported glyph does not break the preview pagination', () => {
  const { html } = render(withText('Ana Sintética 🚀\nana@exemplo.test\nResumo\nTexto sintético.'));
  assert.match(asText(html), /🚀/u);
  assert.doesNotMatch(html, /Page \d+ of/u);
});

test('a broken role meta and its rules are visible on the derived pages', async () => {
  const document = withText(`Ana Sintética
ana@exemplo.test
Experiência
Engenheiro Sintético 2019 – 2024 · Desenvolvedor · Remoto · Berlim
- Entrega sintética verificável.`);
  const { html, layout } = render(document);
  const pagination = paginateCv(layout);
  const extracted = await extractPages(await buildPreparedPdf(document));
  const pageText = previewPages(html)[0]?.text ?? asText(html);
  for (const line of extracted.pages[0]) assert.ok(pageText.includes(line), `missing ${line}`);
  assert.match(pageText, /Desenvolvedor/u);
  assert.match(pageText, /Remoto/u);
  assert.match(pageText, /· Berlim/u);
  assert.equal(pagination.ops.filter(op => op.kind === 'rule').length, 1);
});

test('cover letter emphasis uses the same content in Markdown, preview and PDF', async () => {
  const subject = 'Application for Forward Deployed Engineer';
  const letter = {
    kind: 'letter',
    title: 'Cover letter',
    letterEmphasis: { company: 'Example Company', skills: ['TypeScript'] },
    parts: [{ referenceId: 'letter', origin: 'Fixture', text: [
      'Example Company', '', subject, '',
      'I led Message Center 2.0 and used TypeScript to reach 21 language and regional variants.',
      '', 'I use TypeScript to deliver maintainable software.',
    ].join('\n') }],
  };
  const formatted = preparedText(letter);
  assert.match(formatted, /\*\*Example Company\*\*/u);
  assert.match(formatted, /\*\*Application for Forward Deployed Engineer\*\*/u);
  assert.match(formatted, /\*\*Message Center 2\.0\*\*/u);
  assert.match(formatted, /\*\*21 language and regional variants\*\*/u);
  const { buildLetterLayout } = await import('../src/domain/curriculum-layout.ts');
  const layout = buildLetterLayout(formatted);
  const html = renderToStaticMarkup(CurriculumPreviewContent({ layout, documentLabel: 'cover letter' }));
  assert.match(html, /<strong>Application for Forward Deployed Engineer<\/strong>/u);
  const { ops } = paginateCv(layout);
  assert.ok(ops.some(op => op.font === 'bold' && op.text === subject));
  assert.ok(ops.some(op => op.font === 'bold' && op.text === 'Message Center 2.0'));
  assert.ok(ops.some(op => op.font === 'regular' && op.text.includes('used TypeScript')));
  const extracted = await extractPages(await buildPreparedPdf(letter));
  assert.match(extracted.pages.flat().join(' '), /21 language and regional variants/u);
  assert.doesNotMatch(extracted.pages.flat().join(' '), /\*\*/u);
});
