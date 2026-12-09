import { assertAiAssistEnabled, OPERATION_LIMITS } from './ai-seg04-guards.mjs';
import { loadReviewedOpenAiApproval, SYNTHETIC_LEDGER_PATH } from './ai-eval-approval.mjs';
import { openSyntheticEvalLedger } from './ai-eval-ledger.mjs';
import { fetchSyntheticCompletion } from './ai-eval-openai-sdk.mjs';
import { invokeOpenAiStructured } from './ai-openai-adapter.mjs';

export function prepareApprovedOpenAiRun({ confirmZdr, env }) {
  if (!assertAiAssistEnabled(env).allowed) return { ok: false, errorCode: 'flag_disabled' };
  if (confirmZdr !== true) return { ok: false, errorCode: 'zdr_unconfirmed' };
  const apiKey = typeof env?.OPENAI_API_KEY === 'string' ? env.OPENAI_API_KEY.trim() : '';
  if (!apiKey) return { ok: false, errorCode: 'missing_api_key' };
  const approval = loadReviewedOpenAiApproval(apiKey);
  if (!approval.ok) return approval;

  let ledger;
  try {
    ledger = openSyntheticEvalLedger(SYNTHETIC_LEDGER_PATH, { expectedId: approval.ledgerId });
  } catch {
    return { ok: false, errorCode: 'ledger_unavailable' };
  }

  return {
    ok: true,
    fixtureBytes: approval.fixtureBytes,
    async invoke({ operation, data }) {
      let transportAttempted = false;
      const result = await invokeOpenAiStructured({
        operation, data, aiAssistEnabled: true, confirmZdr: true, apiKey, endpoint: approval.endpoint,
        async fetchImpl(endpoint, init) {
          const startedAt = performance.now();
          return fetchSyntheticCompletion({
            endpoint, init, apiKey, timeoutMs: OPERATION_LIMITS[operation].timeoutMs,
            async send(url, request) {
              if (Date.now() >= approval.validUntil) {
                throw Object.assign(new Error('approval_window_closed'), { code: 'approval_window_closed' });
              }
              let reserved;
              try {
                reserved = ledger.reserve(OPERATION_LIMITS[operation].maxCostUsd);
              } catch {
                throw Object.assign(new Error('ledger_unavailable'), { code: 'ledger_unavailable' });
              }
              if (!reserved) throw Object.assign(new Error('budget_exceeded'), { code: 'budget_exceeded' });
              if (Date.now() >= approval.validUntil) {
                throw Object.assign(new Error('approval_window_closed'), { code: 'approval_window_closed' });
              }
              if (request.signal.aborted || performance.now() - startedAt >= OPERATION_LIMITS[operation].timeoutMs) {
                throw Object.assign(new Error('timeout'), { code: 'timeout' });
              }
              transportAttempted = true;
              return globalThis.fetch(url, request);
            },
          });
        },
      });
      return { ...result, transportAttempted };
    },
    getSnapshot() {
      try {
        return ledger.getSnapshot();
      } catch {
        return null;
      }
    },
    close: ledger.close,
  };
}
