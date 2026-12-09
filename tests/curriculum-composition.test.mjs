import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { PDFDocument } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { renderToStaticMarkup } from 'react-dom/server';
import { CurriculumPreviewContent } from '../src/components/curriculum-preview-content.ts';
import {
  buildLetterLayout, buildResumeLayout, resumeTextLines, sectionLabel,
} from '../src/domain/curriculum-layout.ts';
import { paginateCv } from '../src/domain/pdf/cv-pagination.ts';
import { preparedText } from '../src/domain/prepared-documents.ts';
import { buildPreparedPdf } from '../src/domain/prepared-downloads.ts';

const source = readFileSync(new URL('../src/domain/prepared-downloads.ts', import.meta.url), 'utf8');

const cvText = `Ana Sintética
ana@exemplo.test · Berlim · +49 170 0000000
Resumo
Engenheira de software com seis anos em serviços web.
Experiência
Engenheira Backend Sênior 04/2023 – Presente
Empresa Sintética · Berlim
- Migrei serviços para uma arquitetura verificável.
- Reduzi a latência em 42% com cache distribuído.
Tech Stack: TypeScript, Node.js e PostgreSQL
Projetos
Observatório CLI — exemplo.test/observatorio 2024
- Criei uma ferramenta sintética de monitoramento.
Formação
B.Sc. em Computação 2016 – 2019
Universidade Sintética
Idiomas
Inglês: fluente | Alemão: intermediário`;

const cv = {
  kind: 'cv',
  title: 'Currículo',
  parts: [{ text: cvText, origin: 'Sintético', referenceId: 'cv-sintetico' }],
};
const withText = (text) => ({ ...cv, parts: [{ ...cv.parts[0], text }] });

async function extract(bytes) {
  class BlockedBinaryDataFactory { async fetch() { throw new Error('blocked'); } }
  const task = getDocument({
    data: bytes, BinaryDataFactory: BlockedBinaryDataFactory, useWorkerFetch: false,
    useSystemFonts: false, disableFontFace: true, isEvalSupported: false, enableXfa: false,
    stopAtErrors: true, verbosity: 0,
  });
  const pdf = await task.promise;
  const lines = [];
  for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
    const page = await pdf.getPage(pageNumber);
    const content = await page.getTextContent();
    for (const item of content.items) {
      if ('str' in item && item.str.trim()) lines.push(item.str.trim());
    }
    page.cleanup();
  }
  return { pages: pdf.numPages, lines, text: lines.join(' ') };
}

test('the shared layout keeps only sections backed by the CV text', () => {
  const layout = buildResumeLayout(preparedText(cv));
  assert.equal(layout.name, 'Ana Sintética');
  assert.ok(layout.contacts.some(contact => contact.includes('ana@exemplo.test')));
  assert.deepEqual(layout.sections.map(section => section.heading), [
    'Resumo', 'Experiência', 'Projetos', 'Formação', 'Idiomas',
  ]);
  const experience = layout.sections.find(section => section.heading === 'Experiência');
  assert.equal(experience.items[0].type, 'entry');
  assert.equal(experience.items[0].title, 'Engenheira Backend Sênior');
  assert.equal(experience.items[0].meta, '04/2023 – Presente');
  assert.equal(experience.items[0].subtitle, 'Empresa Sintética · Berlim');
  assert.deepEqual(experience.items[0].bullets, [
    'Migrei serviços para uma arquitetura verificável.',
    'Reduzi a latência em 42% com cache distribuído.',
  ]);
  assert.equal(experience.items[0].stack.text, 'TypeScript, Node.js e PostgreSQL');
  const projects = layout.sections.find(section => section.heading === 'Projetos');
  assert.equal(projects.items[0].meta, '2024');
  assert.equal(projects.items[0].bullets.length, 1);
  assert.ok(!layout.sections.some(section => /open source/i.test(section.heading)));
});

test('the reading-order text keeps every original token and invents none', () => {
  const layout = buildResumeLayout(preparedText(cv));
  const output = resumeTextLines(layout).join(' ').toLocaleLowerCase('pt-BR');
  const tokens = preparedText(cv).split(/\s+/u).map(token => token.replace(/^\W+|\W+$/gu, '').toLocaleLowerCase('pt-BR')).filter(token => token.length > 3);
  for (const token of tokens) assert.ok(output.includes(token), `missing ${token}`);
  assert.doesNotMatch(output, /Lucas Silva|FinTech ScaleUp|KubeWatch|lucassilva\.dev/iu);
  assert.ok(resumeTextLines(layout).includes(sectionLabel('Projetos')));
});

test('a suffix after the recognized date survives in the shared layout, PDF and preview', async () => {
  const suffixed = withText(`Ana Sintética
ana@exemplo.test
Experiência
Engenheiro Sintético 2019 – 2024 · Berlim
- Entrega sintética verificável.`);
  const layout = buildResumeLayout(preparedText(suffixed));
  const entry = layout.sections.find(section => section.heading === 'Experiência').items[0];
  assert.equal(entry.title, 'Engenheiro Sintético');
  assert.equal(entry.meta, '2019 – 2024 · Berlim');
  assert.ok(resumeTextLines(layout).includes('2019 – 2024 · Berlim'));
  const html = renderToStaticMarkup(CurriculumPreviewContent({ layout }));
  const previewText = html.replace(/<[^>]*>/g, ' ').replace(/\s+/gu, ' ');
  assert.ok(previewText.includes('2019 – 2024 · Berlim'), 'preview missing the final token');
  const extracted = await extract(await buildPreparedPdf(suffixed));
  assert.ok(extracted.text.includes('2019 – 2024 · Berlim'), 'PDF missing the final token');
  assert.ok(extracted.text.indexOf('Engenheiro Sintético') < extracted.text.indexOf('Berlim'));
});

test('every wrapped line of a role meta is drawn in the PDF', async () => {
  const longMeta = withText(`Ana Sintética
ana@exemplo.test
Experiência
Engenheiro Sintético 2019 – 2024 · Desenvolvedor · Remoto
- Entrega sintética verificável.`);
  const extracted = await extract(await buildPreparedPdf(longMeta));
  const metaLines = extracted.lines.filter(line => /2019|Desenvolvedor|Remoto/u.test(line));
  assert.ok(metaLines.length >= 2, 'expected the meta to wrap into more than one line');
  assert.match(extracted.text, /Desenvolvedor/u);
  assert.match(extracted.text, /Remoto/u);
});

test('a section without a heading draws no rule in either surface', async () => {
  const introOnly = withText(`Ana Sintética
ana@exemplo.test
Resumo executivo sintético verificável.`);
  const layout = buildResumeLayout(preparedText(introOnly));
  assert.equal(layout.sections.length, 1);
  assert.equal(layout.sections[0].heading, '');
  const html = renderToStaticMarkup(CurriculumPreviewContent({ layout }));
  assert.doesNotMatch(html, /<h3/u);
  const extracted = await extract(await buildPreparedPdf(introOnly));
  assert.match(extracted.text, /Resumo executivo sintético verificável/u);
  const { ops } = paginateCv(layout);
  assert.equal(ops.filter(op => op.kind === 'rule').length, 0);
});

test('a one-page curriculum keeps selectable text in visual reading order', async () => {
  const bytes = await buildPreparedPdf(cv);
  const pdf = await PDFDocument.load(bytes);
  assert.equal(pdf.getPageCount(), 1);
  const { width, height } = pdf.getPage(0).getSize();
  assert.ok(Math.abs(width - 595.28) < 0.1 && Math.abs(height - 841.89) < 0.1, 'expected A4');
  assert.match(
    readFileSync(new URL('../src/domain/pdf/compose-cv.ts', import.meta.url), 'utf8'),
    /thickness: ruleWidth/,
  );
  const extracted = await extract(bytes);
  assert.equal(extracted.pages, 1);
  const haystack = extracted.text.toLocaleLowerCase('pt-BR');
  let cursor = -1;
  for (const term of ['ana sintética', 'ana@exemplo.test', 'resumo', 'experiência',
    'migrei serviços', 'tech stack', 'projetos', 'formação', 'idiomas']) {
    const next = haystack.indexOf(term, cursor + 1);
    assert.ok(next > cursor, `out of order or missing: ${term}`);
    cursor = next;
  }
  assert.doesNotMatch(extracted.text, /Lucas Silva|FinTech ScaleUp/iu);
});

test('a multi-page curriculum paginates without losing the first or last entry', async () => {
  const entries = Array.from({ length: 30 }, (_, index) =>
    `Projeto Sintético ${index + 1} 2024\n- Entrega verificável número ${index + 1} com TypeScript e PostgreSQL.`);
  const longCv = {
    ...cv,
    parts: [{ ...cv.parts[0], text: `Pessoa Sintética Longa\npessoa@exemplo.test\nExperiência\n${entries.join('\n')}` }],
  };
  const bytes = await buildPreparedPdf(longCv);
  const pdf = await PDFDocument.load(bytes);
  assert.ok(pdf.getPageCount() > 1, 'expected more than one A4 page');
  const extracted = await extract(bytes);
  assert.equal(extracted.pages, pdf.getPageCount());
  assert.match(extracted.text, /Pessoa Sintética Longa/);
  assert.match(extracted.text, /Projeto Sintético 30/);
  assert.ok(extracted.text.indexOf('Projeto Sintético 1') < extracted.text.indexOf('Projeto Sintético 30'));
});

test('preview and PDF expose the same lines from the shared composition model', async () => {
  const layout = buildResumeLayout(preparedText(cv));
  const html = renderToStaticMarkup(CurriculumPreviewContent({ layout }));
  const previewText = html.replace(/<[^>]*>/g, ' ').replace(/\s+/gu, ' ');
  const pdfText = (await extract(await buildPreparedPdf(cv))).text.replace(/\s+/gu, ' ');
  assert.match(html, /role="region"/);
  assert.match(html, /aria-label="A4 preview of resume"/);
  for (const line of resumeTextLines(layout)) {
    assert.ok(previewText.includes(line), `preview missing: ${line}`);
    assert.ok(pdfText.includes(line), `PDF missing: ${line}`);
  }
});

test('letter PDF, Markdown and download entry points remain intact', async () => {
  const letter = {
    kind: 'letter',
    title: 'Carta de apresentação',
    parts: [{ text: 'Olá, equipe sintética.\n\nGostaria de me candidatar à vaga sintética.', origin: 'Vaga', referenceId: 'job-1' }],
  };
  const extracted = await extract(await buildPreparedPdf(letter));
  assert.equal(extracted.pages, 1);
  assert.match(extracted.text, /Olá, equipe sintética/);
  assert.equal(preparedText(letter), 'Olá, equipe sintética.\n\nGostaria de me candidatar à vaga sintética.');
  assert.ok(source.includes("export type DownloadFormat = 'pdf' | 'md'"));
  assert.ok(source.includes('Cover Letter'));
  assert.ok(source.includes('text/markdown;charset=utf-8'));
  assert.ok(source.includes('buildCurriculumPdf'));
});

test('no data from the reference PDF is embedded in the composition code', () => {
  for (const file of [
    '../src/domain/curriculum-layout.ts',
    '../src/domain/pdf/compose-cv.ts',
    '../src/components/curriculum-preview.tsx',
    '../src/components/curriculum-preview-content.ts',
  ]) {
    assert.doesNotMatch(readFileSync(new URL(file, import.meta.url), 'utf8'),
      /Lucas Silva|FinTech ScaleUp|CloudCommerce|KubeWatch|lucassilva\.dev|Tech_Resume_ATS_Germany/iu, file);
  }
});

test('a reflowed English CV preserves dated entries and drops imported page headers', async () => {
  const document = withText(`Ana Sintética
ana@exemplo.test
CV 1 of 2
Curriculum Vitae
Personal Details
WORK EXPERIENCE
01.2022 – 12.2026 Frontend Software Developer
Example, Berlin
• Built accessible applications.
EDUCATION
2019 - 2025 Engineering
Example University Ana Sintética
ana@exemplo.test
CV 2 of 2
Professional Skills
Frontend application development`);
  const layout = buildResumeLayout(preparedText(document));
  const experience = layout.sections.find(({ heading }) => heading === 'WORK EXPERIENCE').items[0];
  assert.equal(experience.title, 'Frontend Software Developer');
  assert.equal(experience.meta, '01.2022 – 12.2026');
  assert.equal(experience.subtitle, 'Example, Berlin');
  assert.deepEqual(experience.bullets, ['Built accessible applications.']);
  const { text } = await extract(await buildPreparedPdf(document));
  assert.doesNotMatch(text, /CV [12] of 2|Curriculum Vitae|Personal Details/);
  assert.equal(text.match(/ana@exemplo\.test/g)?.length, 1);
  assert.match(text, /Example University/);
  assert.ok(text.indexOf('PROFESSIONAL SKILLS') < text.indexOf('WORK EXPERIENCE'));
});

test('a long resume puts career and education on page one without repeating titles or breaking the selected entries', () => {
  const roles = Array.from({ length: 8 }, (_, index) =>
    [`Synthetic Role ${index + 1} 2020 – 2024`, 'Example Company',
      ...Array.from({ length: 5 }, (_, bullet) => `- Verified Delivery: Evidence ${index + 1}-${bullet + 1} demonstrates measurable work on a synthetic feature.`),
    ].join('\n'));
  const layout = buildResumeLayout([
    'Ana Sintética', 'ana@example.test', 'Work Experience', ...roles,
    'Independent Contributor', 'Example Project', '- Product Delivery: Built a synthetic prototype.',
    'Education', 'Computer Science 2015 – 2019', 'Example University',
  ].join('\n'));
  const { runs } = paginateCv(layout);
  const titleOnFirstPage = (title) => runs.some(run => run.page === 1 && run.kind === 'entry-title' && run.text === title);
  for (let role = 1; role <= 8; role++) {
    assert.ok(titleOnFirstPage(`Synthetic Role ${role}`));
    const details = runs.filter(run => run.kind === 'bullet' && run.text.includes(`Evidence ${role}-`));
    assert.ok(details.length > 0 && details.length < 5);
    assert.equal(runs.filter(run => run.kind === 'entry-title' && run.text === `Synthetic Role ${role}`).length, 1);
    assert.equal(new Set(details.map(run => run.page)).size, 1);
    assert.ok(runs.some(run => run.page === details[0].page && run.kind === 'entry-title' && run.text === `Synthetic Role ${role}`));
  }
  assert.ok(titleOnFirstPage('Independent Contributor'));
  assert.ok(titleOnFirstPage('Computer Science'));
  assert.ok(runs.some(run => run.page === 1 && run.text.includes('Verified Delivery')));
});

test('cover letter and resume share header geometry while keeping the letter body intact', async () => {
  const text = 'Ana Sintética\nana@example.test · Berlin\n\nDear Hiring Team,\n\nThank you for your time.';
  const layout = buildLetterLayout(text);
  const header = (document) => paginateCv(document).runs.filter(run => ['name', 'contact'].includes(run.kind));
  assert.deepEqual(header(layout), header(buildResumeLayout(text)));
  assert.equal(header(layout).length, 2);
  assert.match(renderToStaticMarkup(CurriculumPreviewContent({ layout, documentLabel: 'cover letter' })), /A4 preview of cover letter/);
  const letter = { kind: 'letter', title: 'Cover letter', parts: [{ text, origin: 'Fixture', referenceId: 'letter' }] };
  const extracted = await extract(await buildPreparedPdf(letter));
  assert.match(extracted.text, /Ana Sintética ana@example\.test · Berlin Dear Hiring Team, Thank you for your time\./);
});
