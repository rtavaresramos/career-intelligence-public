import { closeSync, lstatSync, openSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { BUDGET_LIMITS } from './ai-seg04-guards.mjs';

const USD_SCALE = 1_000_000;
const MONTH_MS = BUDGET_LIMITS.windowDays * 24 * 60 * 60 * 1000;
export const SYNTHETIC_LEDGER_ID_PATTERN = /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/;

function validUsd(value) {
  return Number.isFinite(value) && value > 0 && Number.isSafeInteger(Math.round(value * USD_SCALE));
}

function totals(db, runId, now) {
  return db.prepare(`
    SELECT
      COALESCE(SUM(CASE WHEN run_id = ? THEN micro_usd ELSE 0 END), 0) AS run,
      COALESCE(SUM(CASE WHEN reserved_at > ? THEN micro_usd ELSE 0 END), 0) AS month
    FROM ai_eval_reservations
  `).get(runId, now - MONTH_MS);
}

function snapshot({ run, month }) {
  const runSpentUsd = run / USD_SCALE;
  const monthlySpentUsd = month / USD_SCALE;
  return {
    accounting: 'reserved_upper_bound',
    runSpentUsd,
    monthlySpentUsd,
    maxRunUsd: BUDGET_LIMITS.maxRunUsd,
    maxMonthlyUsd: BUDGET_LIMITS.maxMonthlyUsd,
    alert70: runSpentUsd >= BUDGET_LIMITS.maxRunUsd * BUDGET_LIMITS.alertRatio
      || monthlySpentUsd >= BUDGET_LIMITS.maxMonthlyUsd * BUDGET_LIMITS.alertRatio,
  };
}

// Provisioning is manual and separate from the runner. Existing files are never
// replaced, and a missing or partly initialized file always blocks execution.
export function initializeSyntheticEvalLedger(file) {
  closeSync(openSync(file, 'wx', 0o600));
  const db = new DatabaseSync(file);
  const ledgerId = randomUUID();
  try {
    db.exec(`
      PRAGMA synchronous = FULL;
      BEGIN IMMEDIATE;
      CREATE TABLE ai_eval_ledger_config (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        version INTEGER NOT NULL CHECK (version = 1),
        ledger_id TEXT NOT NULL
      ) STRICT;
      CREATE TABLE ai_eval_reservations (
        run_id TEXT NOT NULL,
        reserved_at INTEGER NOT NULL,
        micro_usd INTEGER NOT NULL CHECK (micro_usd > 0 AND micro_usd <= 5000000)
      ) STRICT;
    `);
    db.prepare('INSERT INTO ai_eval_ledger_config VALUES (1, 1, ?)').run(ledgerId);
    db.exec('COMMIT');
    return ledgerId;
  } finally {
    db.close();
  }
}

export function openSyntheticEvalLedger(file, { clock = Date.now, expectedId } = {}) {
  const info = lstatSync(file);
  if (!info.isFile() || (info.mode & 0o077) !== 0) throw new Error('ledger_unavailable');
  const db = new DatabaseSync(file);
  try {
    db.exec('PRAGMA busy_timeout = 3500; PRAGMA synchronous = FULL;');
    const meta = db.prepare('SELECT version, ledger_id FROM ai_eval_ledger_config WHERE id = 1').get();
    if (meta?.version !== 1 || !SYNTHETIC_LEDGER_ID_PATTERN.test(meta?.ledger_id ?? '')
      || (expectedId !== undefined && meta.ledger_id !== expectedId)) throw new Error('ledger_unavailable');
    const runId = randomUUID();
    const append = db.prepare('INSERT INTO ai_eval_reservations (run_id, reserved_at, micro_usd) VALUES (?, ?, ?)');
    function assertCurrentFile() {
      const actual = lstatSync(file);
      if (!actual.isFile() || (actual.mode & 0o077) !== 0 || actual.dev !== info.dev || actual.ino !== info.ino) {
        throw new Error('ledger_unavailable');
      }
    }
    const getSnapshot = () => {
      assertCurrentFile();
      return snapshot(totals(db, runId, clock()));
    };
    // Exercise the schema before any outbound attempt, including an empty ledger.
    getSnapshot();
    return {
      reserve(maxCostUsd) {
        assertCurrentFile();
        const now = clock();
        if (!validUsd(maxCostUsd) || !Number.isSafeInteger(now)) throw new Error('ledger_unavailable');
        const amount = Math.ceil(maxCostUsd * USD_SCALE);
        db.exec('BEGIN IMMEDIATE');
        try {
          const { run, month } = totals(db, runId, now);
          const permitted = run + amount <= BUDGET_LIMITS.maxRunUsd * USD_SCALE
            && month + amount <= BUDGET_LIMITS.maxMonthlyUsd * USD_SCALE;
          if (permitted) append.run(runId, now, amount);
          db.exec('COMMIT');
          assertCurrentFile();
          return permitted;
        } catch (failure) {
          if (db.isTransaction) db.exec('ROLLBACK');
          throw failure;
        }
      },
      getSnapshot,
      close: () => db.close(),
    };
  } catch (failure) {
    db.close();
    throw failure;
  }
}
