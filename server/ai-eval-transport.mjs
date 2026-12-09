export const MAX_EVAL_RESPONSE_BYTES = 128 * 1024;
export const MAX_EVAL_REQUEST_BYTES = 16 * 1024;
export const MAX_EVAL_COMPLETION_TOKENS = 2048;

const error = (code, statusCode) => Object.assign(new Error(code), { code, statusCode });

async function readBoundedJson(response, signal) {
  const length = response.headers?.get('content-length');
  if (length !== null && length !== undefined && Number(length) > MAX_EVAL_RESPONSE_BYTES) {
    throw error('response_too_large', response.status);
  }
  try {
    if (!response.body?.getReader) {
      // Older injected mock transports expose only json(). Native fetch always
      // supplies a stream for a successful model response.
      const value = await response.json();
      if (Buffer.byteLength(JSON.stringify(value)) > MAX_EVAL_RESPONSE_BYTES) {
        throw error('response_too_large', response.status);
      }
      return value;
    }
    const reader = response.body.getReader();
    const cancel = () => { void reader.cancel().catch(() => {}); };
    signal.addEventListener('abort', cancel, { once: true });
    const chunks = [];
    let bytes = 0;
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        bytes += value.byteLength;
        if (bytes > MAX_EVAL_RESPONSE_BYTES) throw error('response_too_large', response.status);
        chunks.push(value);
      }
    } catch (failure) {
      cancel();
      throw failure;
    } finally {
      signal.removeEventListener('abort', cancel);
      reader.releaseLock();
    }
    return JSON.parse(Buffer.concat(chunks, bytes).toString('utf8'));
  } catch (failure) {
    if (failure?.code === 'response_too_large') throw failure;
    throw error('invalid_json', response.status);
  }
}

export async function requestBoundedEvalJson({ fetchImpl, endpoint, init, timeoutMs }) {
  const controller = new AbortController();
  let deadline;
  const expiry = new Promise((_resolve, reject) => {
    deadline = setTimeout(() => {
      reject(error('timeout'));
      controller.abort();
    }, timeoutMs);
  });
  async function request() {
    const response = await fetchImpl(endpoint, { ...init, redirect: 'error', signal: controller.signal });
    if (controller.signal.aborted) throw error('timeout');
    if (!response?.ok) throw error('http_error', response?.status ?? 0);
    return { body: await readBoundedJson(response, controller.signal), status: response.status };
  }
  try {
    return await Promise.race([request(), expiry]);
  } finally {
    clearTimeout(deadline);
    controller.abort();
  }
}
