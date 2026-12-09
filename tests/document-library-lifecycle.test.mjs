import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { PDFDocument } from 'pdf-lib';
import { createBffServer } from '../server/bff.mjs';
import { SqliteStorageRepository } from '../server/db.mjs';

async function makePdf(name) {
  const pdf = await PDFDocument.create();
  pdf.addPage().drawText(name);
  return Buffer.from(await pdf.save());
}

test('library edits older documents and keeps, serves, replaces, and removes original PDFs', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'ci-document-library-'));
  const repository = new SqliteStorageRepository({ dataDir: directory });
  const server = createBffServer({ repository, port: 0, logger: { info() {}, warn() {} } });
  try {
    const { port } = await server.listen();
    const base = `http://127.0.0.1:${port}/api/profile`;
    const change = async (action, status = 200) => {
      const response = await fetch(base, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(action),
      });
      const result = await response.json();
      assert.equal(response.status, status, JSON.stringify(result));
      return result.state;
    };
    const getOriginal = (id) => fetch(`${base}/documents/${id}/original.pdf`);

    const legacy = await change({ type: 'document', kind: 'cv', title: 'Older resume', text: 'Old contact', sourceKind: 'pdf' });
    const id = legacy.activeDocuments.cv;
    assert.equal((await getOriginal(id)).status, 404);
    assert.equal((await change({ type: 'updateDocument', id, title: 'Older resume', text: 'New contact' })).documents[0].text, 'New contact');

    const first = await makePdf('Sample contact');
    const pdf = { name: 'resume.pdf', base64: first.toString('base64') };
    const saved = await change({ type: 'updateDocument', id, title: 'My resume', text: 'Sample contact', originalPdf: pdf });
    assert.equal(saved.documents[0].originalPdfName, 'resume.pdf');
    assert.equal(saved.activeDocuments.cv, id);
    assert.ok(!JSON.stringify(saved).includes(pdf.base64));

    await change({ type: 'updateDocument', id, title: 'My resume', text: 'Edited phone' });
    const response = await getOriginal(id);
    assert.equal(response.headers.get('content-type'), 'application/pdf');
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), first);

    await change({ type: 'updateDocument', id, title: 'Bad replacement', text: 'Bad text', originalPdf: { ...pdf, base64: 'Zg==' } }, 422);
    assert.equal(repository.profiles.read().documents[0].text, 'Edited phone');
    assert.deepEqual(Buffer.from(await (await getOriginal(id)).arrayBuffer()), first);

    const replacementText = 'Developed and tested software for customers using TypeScript, React, and accessible interfaces.';
    const replacement = await makePdf(replacementText);
    await change({
      type: 'updateDocument', id, title: 'My resume', text: replacementText,
      originalPdf: { name: 'replacement.pdf', base64: replacement.toString('base64') },
    });
    assert.deepEqual(Buffer.from(await (await getOriginal(id)).arrayBuffer()), replacement);

    const alternative = await change({ type: 'document', kind: 'cv', title: 'Other resume', text: 'Sample contact', sourceKind: 'pdf', originalPdf: pdf });
    const alternativeId = alternative.documents[0].id;
    const job = repository.createApplication({ company: 'Sample', role: 'Engineer', jobDescription: 'Build software and support customers. Develop accessible React interfaces using TypeScript and test user-facing changes.' });
    const snapshot = repository.evaluations.add(job.id, {
      jobDescription: job.jobDescription,
      documents: { cv: { versionId: id } },
    });
    const deleted = await change({ type: 'removeDocument', id });
    assert.equal(deleted.activeDocuments.cv, alternativeId);
    assert.equal((await getOriginal(id)).status, 404);
    assert.deepEqual(repository.evaluations.list(job.id)[0], snapshot);
    await change({ type: 'erase' });
    assert.equal((await getOriginal(alternativeId)).status, 404);
  } finally {
    if (server.server.listening) await server.close();
    repository.close();
    rmSync(directory, { recursive: true, force: true });
  }
});
