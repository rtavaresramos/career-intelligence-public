import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PDFDocument } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { DemoStorageAdapter } from '../src/adapters/demo-storage.ts';
import { extractPdf } from '../src/domain/pdf/extract.ts';
import { buildPreparedPdf } from '../src/domain/prepared-downloads.ts';
import { prepareDocuments, preparedText } from '../src/domain/prepared-documents.ts';
import { emptyProfileState } from '../src/domain/profile.ts';
import { createDemoSeed } from '../src/domain/seed.ts';

const job = createDemoSeed().find(item => item.status === 'Em preparo');
const profile = {
  ...emptyProfileState(),
  activeDocuments: { cv: 'cv-1', letter: null },
  documents: [{
    id: 'cv-1', kind: 'cv', title: 'Currículo base', text: 'Resumo\nEngenharia de aplicações.\n\nExperiência\nProjetos com TypeScript.',
    version: 1, createdAt: '2026-11-27T00:00:00Z',
  }],
  evidence: [
    { id: 'one', text: 'Criei aplicações com TypeScript.' },
    { id: 'two', text: 'Otimizei consultas em SQLite e PostgreSQL para aplicações Node.js.' },
    { id: 'three', text: 'Organizei uma exposição de fotografia.' },
  ],
};

test('preparation ranks literal evidence, keeps its origins and scores the generated text', () => {
  const first = prepareDocuments(job, profile);
  assert.deepEqual(first, prepareDocuments(job, profile));
  assert.deepEqual(first.documents.cv.parts.map(part => part.referenceId), ['cv-1', 'two', 'one']);
  assert.equal(first.documents.letter, undefined);
  assert.equal(first.report.score.dimensions.length, 5);
  assert.ok(first.report.documents.cv.checklist.length > 0);

  assert.throws(() => prepareDocuments(job, emptyProfileState()), /base resume/);
  const large = prepareDocuments(job, { ...profile, documents: [{ ...profile.documents[0], text: 'a'.repeat(51_000) }] });
  assert.equal(preparedText(large.documents.cv).length, 50_000);
});

test('generated PDF paginates text and preserves Portuguese characters', async () => {
  const prepared = prepareDocuments(job, profile).documents.cv;
  const sample = 'Currículo sintético: áàâãéêíóôõúüç ÁÀÂÃÉÊÍÓÔÕÚÜÇ ºª — informações e experiência.\n';
  const bytes = await buildPreparedPdf({
    ...prepared,
    parts: [{ ...prepared.parts[0], text: sample.repeat(90) }],
  });
  const pdf = await PDFDocument.load(bytes);
  assert.equal(pdf.getTitle(), 'Resume');
  assert.ok(pdf.getPageCount() > 1);
  class BlockedBinaryDataFactory { async fetch() { throw new Error('blocked'); } }
  const extracted = await extractPdf(bytes, getDocument, BlockedBinaryDataFactory);
  assert.ok('result' in extracted);
  assert.equal(extracted.result.pages, pdf.getPageCount());
  assert.ok(extracted.result.text.includes('Currículo sintético: áàâãéêíóôõúüç ÁÀÂÃÉÊÍÓÔÕÚÜÇ ºª — informações e experiência.'));
  await assert.rejects(
    buildPreparedPdf({ ...prepared, parts: [{ ...prepared.parts[0], text: 'Texto 🧪' }] }),
    /Markdown/,
  );
});

test('preparation transitions are idempotent and preserve state when a Demo write fails', async () => {
  const values = new Map();
  let fail = false;
  const storage = {
    getItem: key => values.get(key) ?? null,
    setItem(key, value) {
      if (fail) throw new Error('Synthetic storage failure');
      values.set(key, value);
    },
  };
  const repository = new DemoStorageAdapter({ storage });
  await assert.rejects(repository.updatePreparation(job.id, 'confirm'), /baixe/i);
  await assert.rejects(repository.moveApplicationStatus(job.id, 'Aplicado'), /fluxo de preparo/i);

  fail = true;
  await assert.rejects(repository.updatePreparation(job.id, 'download'), /synthetic storage failure/i);
  assert.deepEqual(await repository.getApplication(job.id), job);
  fail = false;

  const downloaded = await repository.updatePreparation(job.id, 'download');
  assert.equal(downloaded.status, 'Aguardando confirmação');
  assert.ok(downloaded.downloadedAt);
  assert.deepEqual(await repository.updatePreparation(job.id, 'download'), downloaded);
  const applied = await repository.updatePreparation(job.id, 'confirm');
  assert.equal(applied.status, 'Aplicado');
  assert.ok(applied.appliedAt >= applied.downloadedAt);
  assert.deepEqual(await repository.updatePreparation(job.id, 'confirm'), applied);

  const reopened = new DemoStorageAdapter({ storage });
  assert.deepEqual(await reopened.updatePreparation(job.id, 'download'), applied);
  assert.equal(applied.statusEvents.length, job.statusEvents.length + 2);
});

test('a saved cover letter exports its own text without a generated introduction or appended evidence', () => {
  const text = 'Dear hiring team,\n\nI would like to discuss how my experience could support your team.\n\nRegards,\nSynthetic Candidate';
  const draft = prepareDocuments(job, {
    ...profile,
    activeDocuments: { ...profile.activeDocuments, letter: 'letter-1' },
    documents: [...profile.documents, { ...profile.documents[0], id: 'letter-1', kind: 'letter', title: 'Base', text }],
  });
  assert.equal(preparedText(draft.documents.letter), text);
  assert.deepEqual(draft.documents.letter.parts.map(({ referenceId }) => referenceId), ['letter-1']);
});
