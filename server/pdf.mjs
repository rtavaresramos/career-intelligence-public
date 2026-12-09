import { Worker } from 'node:worker_threads';
import { PDF_LIMITS, checkPdfSignature, pdfError } from '../src/domain/pdf/contract.ts';
import { createPdfQueue, supervisePdf } from '../src/domain/pdf/supervisor.ts';

const enqueue = createPdfQueue();

export function startPdfWorker() {
  const worker = new Worker(new URL('./pdf-worker.mjs', import.meta.url), {
    resourceLimits: { maxOldGenerationSizeMb: 128, maxYoungGenerationSizeMb: 32, stackSizeMb: 4 },
    stdout: true,
    stderr: true,
    execArgv: [],
  });
  worker.stdout.resume();
  worker.stderr.resume();
  return {
    listen(resolve, fail) {
      worker.once('message', resolve);
      worker.once('error', fail);
      worker.once('exit', fail);
    },
    send: data => worker.postMessage(data, [data]),
    terminate: () => worker.terminate(),
  };
}

export function extractRequestPdf(request) {
  if (Number(request.headers['content-length']) > PDF_LIMITS.bytes) {
    return Promise.reject(pdfError('PDF_SIZE'));
  }
  return enqueue(async () => {
    const bytes = await readPdf(request);
    return supervisePdf(startPdfWorker, bytes);
  });
}

function readPdf(request) {
  if (request.destroyed) throw pdfError('PDF_INVALID');
  return new Promise((resolve, reject) => {
    let length = 0;
    const chunks = [];
    const signature = new Uint8Array(5);
    const timeout = setTimeout(() => fail(pdfError('PDF_TIMEOUT')), PDF_LIMITS.timeoutMs);
    function cleanup() {
      clearTimeout(timeout);
      request.off('data', receive);
      request.off('end', finish);
      request.off('error', interrupted);
      request.off('close', interrupted);
    }
    function fail(error) {
      cleanup();
      reject(error);
    }
    function interrupted() {
      fail(pdfError('PDF_INVALID'));
    }
    function receive(chunk) {
      try {
        if (length + chunk.length > PDF_LIMITS.bytes) throw pdfError('PDF_SIZE');
        if (length < signature.length) {
          signature.set(chunk.subarray(0, signature.length - length), length);
          if (length + chunk.length >= signature.length) checkPdfSignature(signature);
        }
        chunks.push(chunk);
        length += chunk.length;
      } catch (error) {
        fail(error);
      }
    }
    function finish() {
      if (length < signature.length) return fail(pdfError('PDF_SIGNATURE'));
      cleanup();
      const bytes = new Uint8Array(length);
      let offset = 0;
      for (const chunk of chunks) {
        bytes.set(chunk, offset);
        offset += chunk.length;
      }
      resolve(bytes.buffer);
    }
    request.on('data', receive);
    request.once('end', finish);
    request.once('error', interrupted);
    request.once('close', interrupted);
  });
}
