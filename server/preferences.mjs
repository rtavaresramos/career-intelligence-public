import { randomUUID } from 'node:crypto';
import { isPreferenceDecision, isPreferenceReason } from '../src/domain/preferences.ts';

function reject(status, code, message) {
  throw Object.assign(new Error(message), { status, code });
}

function sanitizeFeatures(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    reject(400, 'INVALID_PREFERENCE_SIGNAL', 'Atributos do sinal de preferência inválidos.');
  }
  const stacks = Array.isArray(raw.stacks)
    ? raw.stacks.filter((item) => typeof item === 'string').slice(0, 30)
    : [];
  const modality = typeof raw.modality === 'string' ? raw.modality.slice(0, 32) : null;
  const seniority = typeof raw.seniority === 'string' ? raw.seniority.slice(0, 32) : null;
  const salaryMin = typeof raw.salaryMin === 'number' && Number.isFinite(raw.salaryMin) ? raw.salaryMin : null;
  const salaryMax = typeof raw.salaryMax === 'number' && Number.isFinite(raw.salaryMax) ? raw.salaryMax : null;
  const salaryCurrency = typeof raw.salaryCurrency === 'string' ? raw.salaryCurrency.slice(0, 8) : null;
  return { stacks, modality, seniority, salaryMin, salaryMax, salaryCurrency };
}

export function createPreferenceStore(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS preference_signals (
      id TEXT PRIMARY KEY,
      application_id TEXT NOT NULL,
      decision TEXT NOT NULL CHECK (decision IN ('accept', 'reject')),
      reason TEXT,
      company TEXT NOT NULL,
      role TEXT NOT NULL,
      features TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_preference_signals_created
      ON preference_signals (created_at DESC);
  `);

  const listStmt = db.prepare(
    'SELECT id, application_id, decision, reason, company, role, features, created_at FROM preference_signals ORDER BY created_at DESC, rowid DESC',
  );
  const insertStmt = db.prepare(
    'INSERT INTO preference_signals (id, application_id, decision, reason, company, role, features, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
  );
  const deleteOneStmt = db.prepare('DELETE FROM preference_signals WHERE id = ?');
  const deleteAllStmt = db.prepare('DELETE FROM preference_signals');

  return {
    list() {
      return listStmt.all().map((row) => ({
        id: row.id,
        applicationId: row.application_id,
        decision: row.decision,
        reason: row.reason ?? null,
        company: row.company,
        role: row.role,
        features: JSON.parse(row.features),
        createdAt: row.created_at,
      }));
    },

    add(payload) {
      if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
        reject(400, 'INVALID_PREFERENCE_SIGNAL', 'Sinal de preferência inválido.');
      }
      if (!isPreferenceDecision(payload.decision)) {
        reject(400, 'INVALID_PREFERENCE_SIGNAL', 'Decisão de triagem inválida.');
      }
      const reason = payload.reason ?? null;
      if (reason !== null && !isPreferenceReason(reason)) {
        reject(400, 'INVALID_PREFERENCE_SIGNAL', 'Motivo de triagem inválido.');
      }
      const applicationId = typeof payload.applicationId === 'string' ? payload.applicationId.trim() : '';
      const company = typeof payload.company === 'string' ? payload.company.trim().slice(0, 160) : '';
      const role = typeof payload.role === 'string' ? payload.role.trim().slice(0, 160) : '';
      if (!applicationId || !company || !role) {
        reject(400, 'INVALID_PREFERENCE_SIGNAL', 'Informe a vaga associada ao sinal de preferência.');
      }
      const features = sanitizeFeatures(payload.features);
      const signal = {
        id: `pref_${randomUUID()}`,
        applicationId,
        decision: payload.decision,
        reason,
        company,
        role,
        features,
        createdAt: new Date().toISOString(),
      };
      insertStmt.run(
        signal.id,
        signal.applicationId,
        signal.decision,
        signal.reason,
        signal.company,
        signal.role,
        JSON.stringify(signal.features),
        signal.createdAt,
      );
      return signal;
    },

    remove(id) {
      deleteOneStmt.run(id);
    },

    erase() {
      deleteAllStmt.run();
    },
  };
}
