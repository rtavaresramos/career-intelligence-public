import { operationOutputSchema, responseJsonSchema } from './ai-operation-output.mjs';
import {
  OPENAI_EVAL_CONFIG,
  OPERATION_LIMITS,
  assertAiAssistEnabled,
  buildSafeTelemetryEvent,
  buildStructuredPromptEnvelope,
  checkResidualPiiAndSanitize,
} from './ai-seg04-guards.mjs';

import { OPENAI_DEFAULT_ENDPOINT } from './ai-eval-approval.mjs';
import {
  MAX_EVAL_COMPLETION_TOKENS,
  MAX_EVAL_REQUEST_BYTES,
  requestBoundedEvalJson,
} from './ai-eval-transport.mjs';

export { OPENAI_DEFAULT_ENDPOINT };

const INPUT_TOKEN_PRICE_USD = 0.0000004;
const OUTPUT_TOKEN_PRICE_USD = 0.0000016;

export function buildResponseJsonSchema(operation = 'gap_analysis') {
  return responseJsonSchema(operation);
}

export function estimateOpenAiCostUsd(usage) {
  const tokensIn = usage?.prompt_tokens ?? usage?.input_tokens;
  const tokensOut = usage?.completion_tokens ?? usage?.output_tokens;
  if (!Number.isSafeInteger(tokensIn) || tokensIn < 1
    || !Number.isSafeInteger(tokensOut) || tokensOut < 0) return null;
  const raw = tokensIn * INPUT_TOKEN_PRICE_USD + tokensOut * OUTPUT_TOKEN_PRICE_USD;
  return {
    tokensIn,
    tokensOut,
    estimatedCostUsd: Math.ceil(raw * 1_000_000) / 1_000_000,
  };
}

function failResult(operation, stage, errorCode, startedAt, extra = {}) {
  return {
    ok: false,
    fallback: true,
    reason: errorCode,
    telemetry: buildSafeTelemetryEvent({
      eventCode: 'ai_adapter_fallback',
      stage,
      operation,
      durationMs: Date.now() - startedAt,
      errorCode,
      ...extra,
    }),
  };
}

export async function invokeOpenAiStructured({
  operation,
  data,
  aiAssistEnabled,
  budgetGuard,
  confirmZdr = false,
  apiKey,
  fetchImpl,
  endpoint = OPENAI_DEFAULT_ENDPOINT,
  env = process.env,
} = {}) {
  const startedAt = Date.now();
  const limit = OPERATION_LIMITS[operation];
  if (!Object.hasOwn(OPERATION_LIMITS, operation)) {
    return failResult(String(operation ?? 'unknown'), 'preflight', 'unsupported_operation', startedAt);
  }

  const flagAllowed =
    typeof aiAssistEnabled === 'boolean' ? aiAssistEnabled : assertAiAssistEnabled(env).allowed;
  if (!flagAllowed) {
    return failResult(operation, 'preflight', 'flag_disabled', startedAt);
  }

  if (confirmZdr !== true) {
    return failResult(operation, 'preflight', 'zdr_unconfirmed', startedAt);
  }

  const resolvedKey = typeof apiKey === 'string' ? apiKey.trim() : (env?.OPENAI_API_KEY ?? '').trim();
  if (!resolvedKey) {
    return failResult(operation, 'preflight', 'missing_api_key', startedAt);
  }

  const piiCheck = checkResidualPiiAndSanitize(data);
  if (!piiCheck.ok) {
    return failResult(operation, 'pii_guard', piiCheck.blockedReason, startedAt);
  }

  if (budgetGuard) {
    const budgetCheck = budgetGuard.canSpend(limit.maxCostUsd);
    if (!budgetCheck.allowed) {
      return failResult(operation, 'budget_guard', budgetCheck.reason, startedAt);
    }
  }

  if (typeof fetchImpl !== 'function' || fetchImpl === globalThis.fetch || endpoint !== OPENAI_DEFAULT_ENDPOINT) {
    return failResult(operation, 'preflight', 'approved_transport_required', startedAt);
  }

  const envelope = buildStructuredPromptEnvelope(operation, piiCheck.sanitized);
  const requestBody = {
    model: OPENAI_EVAL_CONFIG.model,
    store: OPENAI_EVAL_CONFIG.store,
    tools: [...OPENAI_EVAL_CONFIG.tools],
    temperature: 0,
    max_completion_tokens: MAX_EVAL_COMPLETION_TOKENS,
    messages: envelope.messages,
    response_format: {
      type: 'json_schema',
      json_schema: {
        name: `ci_${operation}_v1`,
        strict: true,
        schema: buildResponseJsonSchema(operation),
      },
    },
  };

  const encodedBody = JSON.stringify(requestBody);
  if (Buffer.byteLength(encodedBody) > MAX_EVAL_REQUEST_BYTES) {
    return failResult(operation, 'preflight', 'request_too_large', startedAt);
  }

  let body;
  let statusCode;
  try {
    ({ body, status: statusCode } = await requestBoundedEvalJson({
      fetchImpl, endpoint, timeoutMs: limit.timeoutMs,
      init: {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${resolvedKey}`,
        },
        body: encodedBody,
      },
    }));
  } catch (error) {
    const recognized = ['timeout', 'http_error', 'invalid_json', 'response_too_large',
      'budget_exceeded', 'ledger_unavailable', 'approval_window_closed'];
    const reason = error?.name === 'AbortError' ? 'timeout'
      : recognized.includes(error?.code) ? error.code : 'network_error';
    return failResult(operation, 'transport', reason, startedAt, { statusCode: error?.statusCode });
  }

  const cost = estimateOpenAiCostUsd(body?.usage);
  if (!cost) return failResult(operation, 'budget_guard', 'usage_invalid', startedAt, { statusCode });
  const budgetSnapshot = budgetGuard ? budgetGuard.recordSpend(cost.estimatedCostUsd) : null;
  if (cost.tokensOut > MAX_EVAL_COMPLETION_TOKENS || cost.estimatedCostUsd > limit.maxCostUsd) {
    return failResult(operation, 'budget_guard', 'output_or_cost_limit_exceeded', startedAt, { statusCode, ...cost });
  }

  const rawContent = body?.choices?.[0]?.message?.content ?? body?.output_text;
  let parsedContent;
  try {
    parsedContent = typeof rawContent === 'string' ? JSON.parse(rawContent) : rawContent;
  } catch {
    return failResult(operation, 'schema', 'invalid_output_json', startedAt, {
      statusCode,
      ...cost,
    });
  }

  const validation = operationOutputSchema(operation).safeParse(parsedContent);
  if (!validation.success) {
    return failResult(operation, 'schema', 'invalid_schema', startedAt, {
      statusCode,
      ...cost,
    });
  }

  return {
    ok: true,
    fallback: false,
    data: validation.data,
    budgetSnapshot,
    telemetry: buildSafeTelemetryEvent({
      eventCode: 'ai_adapter_ok',
      stage: 'complete',
      operation,
      durationMs: Date.now() - startedAt,
      statusCode,
      ...cost,
    }),
  };
}
