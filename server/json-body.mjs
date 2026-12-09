import { MAX_BODY_BYTES } from './validation.mjs';

export function readJsonBodyStream(request, maxBytes = MAX_BODY_BYTES) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let totalBytes = 0;
    let rejected = false;

    request.on('data', (chunk) => {
      if (rejected) return;
      totalBytes += chunk.length;
      if (totalBytes > maxBytes) {
        rejected = true;
        const error = new Error('Payload excede o limite permitido.');
        error.status = 413;
        error.code = 'PAYLOAD_TOO_LARGE';
        reject(error);
        return;
      }
      chunks.push(chunk);
    });

    request.on('end', () => {
      if (rejected) return;
      if (totalBytes === 0) {
        resolve({});
        return;
      }
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        resolve(JSON.parse(raw));
      } catch {
        const error = new Error('JSON inválido no corpo da requisição.');
        error.status = 400;
        error.code = 'INVALID_JSON';
        reject(error);
      }
    });

    request.on('error', () => {
      if (rejected) return;
      const error = new Error('Falha ao ler o corpo da requisição.');
      error.status = 400;
      error.code = 'BODY_READ_ERROR';
      reject(error);
    });
  });
}
