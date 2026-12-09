import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { test } from 'node:test';
import { Worker } from 'node:worker_threads';
import { createBffServer } from '../server/bff.mjs';
import { SqliteStorageRepository } from '../server/db.mjs';
import { extractRequestPdf } from '../server/pdf.mjs';
import { PDF_LIMITS } from '../src/domain/pdf/contract.ts';
import { createPdfQueue, supervisePdf } from '../src/domain/pdf/supervisor.ts';
import { evaluateDocuments } from '../src/domain/grader/scorer.ts';
import { syntheticPdf } from './pdf-fixtures.mjs';
import { jobDescription, syntheticCv } from './grader-fixtures.mjs';

function incoming(...chunks) {
  const stream = Readable.from(chunks);
  stream.headers = {};
  return stream;
}

test('supervised PDF extraction handles A4, Letter, chunked signature, and the exact 10 MB limit', async () => {
  const expected = 'Synthetic TypeScript and React evidence';
  for (const box of ['595 842', '612 792']) {
    const pdf = syntheticPdf({ box, bytes: PDF_LIMITS.bytes });
    assert.equal(pdf.length, PDF_LIMITS.bytes);
    assert.deepEqual(await extractRequestPdf(incoming(pdf.subarray(0, 2), pdf.subarray(2))), {
      text: expected, pages: 1, status: 'text',
    });
  }
});

test('malformed, protected, and over-budget PDFs return fixed codes, then a valid request succeeds', async () => {
  const encrypted = await readFile(new URL('./fixtures/protected-synthetic.pdf', import.meta.url));
  const samples = [
    [Buffer.from('not a PDF'), 'PDF_SIGNATURE'],
    [Buffer.from('%PDF-1.4\nCorrupted synthetic data'), 'PDF_INVALID'],
    [encrypted, 'PDF_PASSWORD'],
    [syntheticPdf({ bytes: PDF_LIMITS.bytes + 1 }), 'PDF_SIZE'],
    [syntheticPdf({ pages: PDF_LIMITS.pages + 1 }), 'PDF_PAGES'],
    [syntheticPdf({ pages: 20, lines: 140, text: 'abcdefghijklmnopqrstuvxyzabcdefghijk'.repeat(3) }), 'PDF_CHARACTERS'],
  ];
  for (const [pdf, code] of samples) {
    await assert.rejects(extractRequestPdf(incoming(pdf.subarray(0, 12), pdf.subarray(12))), { code });
  }
  const next = await extractRequestPdf(incoming(syntheticPdf()));
  assert.equal(next.status, 'text');
});

test('a scanned PDF produces a partial combined report without a comparable score', async () => {
  const scan = await extractRequestPdf(incoming(syntheticPdf({ scanned: true })));
  assert.deepEqual(scan, { text: '', pages: 1, status: 'scanned' });
  const { report } = evaluateDocuments({
    documents: { cv: syntheticCv, letter: scan.text }, sources: { letter: 'pdf' }, jobDescription,
  });
  assert.equal(report.status, 'partial');
  assert.equal(report.score.overall, null);
  assert.equal(report.documents.cv.status, 'complete');
  assert.equal(report.documents.letter.document_diagnostics.extractionQuality, 'pdf_without_text');
  assert.match(report.documents.letter.document_diagnostics.warnings.join(' '), /Paste the document text/);
});

test('the supervisor terminates an unresponsive worker at 5 s and frees the active slot', async () => {
  const enqueue = createPdfQueue();
  let terminated = false;
  const stalled = enqueue(() => supervisePdf(() => {
    const worker = new Worker('setInterval(() => {}, 1000)', { eval: true, execArgv: [] });
    return {
      listen(resolve, fail) {
        worker.once('message', resolve);
        worker.once('error', fail);
      },
      send: bytes => worker.postMessage(bytes),
      async terminate() { await worker.terminate(); terminated = true; },
    };
  }, new ArrayBuffer(0)));
  const after = enqueue(() => extractRequestPdf(incoming(syntheticPdf())));
  await assert.rejects(enqueue(async () => null), { code: 'PDF_BUSY' });
  await assert.rejects(stalled, { code: 'PDF_TIMEOUT' });
  assert.equal(terminated, true);
  assert.equal((await after).status, 'text');
});

test('the BFF closes an incomplete upload after a sanitized rejection or timeout', async (t) => {
  const dataDir = await mkdtemp(join(tmpdir(), 'ci-pdf-http-'));
  const repository = new SqliteStorageRepository({ dataDir });
  const logs = [];
  const logger = { info: fields => logs.push(fields), warn: fields => logs.push(fields), error: fields => logs.push(fields) };
  const bff = createBffServer({ repository, port: 0, logger });
  t.after(async () => {
    if (bff.server.listening) await bff.close();
    repository.close();
    await rm(dataDir, { recursive: true, force: true });
  });
  const { port } = await bff.listen();
  const url = `http://127.0.0.1:${port}/api/pdf/text`;

  function sendPartial(body, contentLength = 100) {
    return new Promise((resolve, reject) => {
      const closed = Promise.withResolvers();
      const upload = request(url, {
        method: 'POST', headers: { 'content-type': 'application/pdf', 'content-length': contentLength },
      }, async (response) => {
        try {
          const chunks = [];
          for await (const chunk of response) chunks.push(chunk);
          await closed.promise;
          resolve({
            status: response.statusCode,
            close: response.headers.connection,
            cacheControl: response.headers['cache-control'],
            body: JSON.parse(Buffer.concat(chunks)),
          });
        } catch (error) { reject(error); }
      });
      upload.on('error', reject);
      upload.once('socket', socket => socket.once('close', closed.resolve));
      upload.setTimeout(8000, () => upload.destroy(new Error('O servidor não encerrou o upload.')));
      upload.write(body);
    });
  }

  const oversize = await sendPartial('%PDF-1.4\nPRIVATE_SYNTHETIC_MARKER', PDF_LIMITS.bytes + 1);
  assert.equal(oversize.status, 413);
  assert.equal(oversize.close, 'close');
  assert.equal(oversize.cacheControl, 'no-store');
  assert.equal(oversize.body.code, 'PDF_SIZE');
  const invalid = await sendPartial('PRIVATE_SYNTHETIC_MARKER');
  assert.equal(invalid.status, 422);
  assert.equal(invalid.close, 'close');
  assert.equal(invalid.cacheControl, 'no-store');
  assert.equal(invalid.body.code, 'PDF_SIGNATURE');
  const stalled = await sendPartial('%PDF-');
  assert.equal(stalled.status, 408);
  assert.equal(stalled.close, 'close');
  assert.equal(stalled.cacheControl, 'no-store');
  assert.equal(stalled.body.code, 'PDF_TIMEOUT');
  for (const record of [oversize, invalid, stalled, ...logs]) {
    assert.doesNotMatch(JSON.stringify(record), /PRIVATE_SYNTHETIC_MARKER/);
  }

  const next = await fetch(url, { method: 'POST', body: syntheticPdf(), headers: { 'content-type': 'application/pdf' } });
  assert.equal(next.status, 200);
  assert.equal((await next.json()).result.status, 'text');
});
