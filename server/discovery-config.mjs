import { createPublicJobSourceAdapter } from './discovery-adapters.mjs';

const CONFIG_KEY = 'CAREER_INTELLIGENCE_DISCOVERY';
const TOP_LEVEL_KEYS = new Set(['enabled', 'boards']);
const BOARD_KEYS = new Set(['id', 'board', 'company', 'region', 'termsReviewedOn', 'termsUrl']);

function invalidConfig() {
  return new Error('DISCOVERY_CONFIG_INVALID: revise CAREER_INTELLIGENCE_DISCOVERY antes de iniciar o BFF.');
}

function hasOnlyKnownKeys(value, known) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
    && Object.keys(value).every((key) => known.has(key));
}

function isReviewDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function hasTermsEvidence({ termsUrl, termsReviewedOn }) {
  if (typeof termsUrl !== 'string' || !isReviewDate(termsReviewedOn)) return false;
  const url = URL.parse(termsUrl);
  return url?.protocol === 'https:' && !url.username && !url.password && !url.port;
}

export function loadDiscoveryAdapters(env = process.env, readJson) {
  const raw = env[CONFIG_KEY];
  if (raw === undefined) return [];
  try {
    const config = JSON.parse(raw);
    if (!hasOnlyKnownKeys(config, TOP_LEVEL_KEYS) || typeof config.enabled !== 'boolean') throw invalidConfig();
    const boards = config.boards === undefined ? [] : config.boards;
    if (!Array.isArray(boards) || (config.enabled && boards.length === 0)) throw invalidConfig();

    const seen = new Set();
    const adapters = boards.map((entry) => {
      if (!hasOnlyKnownKeys(entry, BOARD_KEYS) || !hasTermsEvidence(entry)) throw invalidConfig();
      const adapter = createPublicJobSourceAdapter(entry, readJson);
      const key = JSON.stringify([entry.id, entry.region ?? 'global', entry.board.toLowerCase()]);
      if (seen.has(key)) throw invalidConfig();
      seen.add(key);
      return adapter;
    });
    return config.enabled ? adapters : [];
  } catch {
    // Do not include local board configuration or review notes in startup errors.
    throw invalidConfig();
  }
}
