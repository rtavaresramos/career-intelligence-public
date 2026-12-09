import OpenAI from 'openai';
import { OPENAI_DEFAULT_ENDPOINT } from './ai-eval-approval.mjs';

const baseURL = new URL('../', OPENAI_DEFAULT_ENDPOINT).href;

export async function fetchSyntheticCompletion({ endpoint, init, apiKey, timeoutMs, send }) {
  if (endpoint !== OPENAI_DEFAULT_ENDPOINT) throw new Error('unexpected_endpoint');

  const client = new OpenAI({
    apiKey,
    adminAPIKey: null,
    organization: null,
    project: null,
    baseURL,
    timeout: timeoutMs,
    maxRetries: 0,
    logLevel: 'off',
    async fetch(url, options) {
      const headers = new Headers(options.headers);
      if (String(url) !== endpoint || options.method !== 'POST' || options.body !== init.body
        || headers.get('authorization') !== `Bearer ${apiKey}`) {
        throw new Error('unexpected_request');
      }

      // Forward only the approved headers. SDK defaults and ambient OpenAI
      // configuration cannot add project, organization or custom headers.
      const response = await send(endpoint, {
        method: options.method,
        body: options.body,
        signal: init.signal,
        redirect: 'error',
        headers: init.headers,
      });

      // The SDK reads error bodies even with asResponse(). Keep provider
      // errors outside that path and let the adapter report just the status.
      if (!response.ok) {
        void response.body?.cancel().catch(() => {});
        throw Object.assign(new Error('http_error'), { code: 'http_error', statusCode: response.status });
      }
      return response;
    },
  });

  try {
    return await client.chat.completions.create(JSON.parse(init.body), { signal: init.signal }).asResponse();
  } catch (error) {
    if (error instanceof OpenAI.APIConnectionError && error.cause) throw error.cause;
    throw error;
  }
}
