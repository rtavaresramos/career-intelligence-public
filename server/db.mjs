import { randomUUID } from 'node:crypto';
import { chmodSync, mkdirSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { hydrateApplication } from './application-hydration.mjs';
import { discoveryKey } from './discovery-key.mjs';
import { createDiscoverySchedule } from './discovery-schedule.mjs';
import { createEvaluationStore } from './evaluations.mjs';
import { createEmbeddingStore } from './local-embeddings.mjs';
import { createPreferenceStore } from './preferences.mjs';
import { createProfileStore } from './profile-store.mjs';
import { createRoadmapStore } from './roadmap-store.mjs';
import { updateJobPreparation } from './job-preparation.mjs';
import { isPreparationStatus } from '../src/domain/application-preparation.ts';
import { generateHrScreenPlaybook } from '../src/domain/hr-screen-playbook.ts';
import { findDuplicateJob } from '../src/domain/duplicate-job.ts';
import {
  normalizeSearch,
  validateCreatePayload,
  validateStatusPayload,
  validateUpdatePayload,
} from './validation.mjs';

export function resolvePrivateDataDir(customDir) {
  const dir = customDir || process.env.CAREER_INTELLIGENCE_DATA_DIR || path.join(os.homedir(), '.career-intelligence-starter');
  return path.resolve(dir);
}

export class SqliteStorageRepository {
  constructor(options = {}) {
    this.mode = 'personal';
    this.dataDir = resolvePrivateDataDir(options.dataDir);
    mkdirSync(this.dataDir, { recursive: true, mode: 0o700 });
    chmodSync(this.dataDir, 0o700);

    this.dbPath = path.join(this.dataDir, options.filename || 'career.db');
    this.db = new DatabaseSync(this.dbPath);
    this.db.exec('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL; PRAGMA secure_delete = ON;');
    this.initSchema();
    this.profiles = createProfileStore(this.db, this.dataDir, options.removeProfileFiles);
    this.embeddings = createEmbeddingStore(this.db, options.embeddingOptions);
    this.roadmap = createRoadmapStore(this.db);
    this.evaluations = createEvaluationStore(this.db, this);
    this.preferences = createPreferenceStore(this.db);
    this.discoverySchedule = createDiscoverySchedule(this.db);
    chmodSync(this.dbPath, 0o600);
  }

  eraseProfileReferences() {
    this.evaluations.erase();
    this.preferences.erase();
    this.embeddings.erase();
  }
  initSchema() {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS job_applications (
        id TEXT PRIMARY KEY,
        company TEXT NOT NULL,
        role TEXT NOT NULL,
        job_description TEXT NOT NULL,
        status TEXT NOT NULL,
        location TEXT,
        source_url TEXT,
        excitement_rating INTEGER,
        hr_screen_playbook TEXT,
        prepared_draft TEXT,
        job_summary TEXT,
        hiring_contact TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        discovered_at TEXT,
        downloaded_at TEXT,
        applied_at TEXT
      );

      CREATE TABLE IF NOT EXISTS job_source_preferences (
        source_id TEXT PRIMARY KEY,
        enabled INTEGER NOT NULL CHECK (enabled IN (0, 1))
      );

      CREATE TABLE IF NOT EXISTS status_events (
        id TEXT PRIMARY KEY,
        application_id TEXT NOT NULL REFERENCES job_applications(id) ON DELETE CASCADE,
        from_status TEXT,
        to_status TEXT NOT NULL,
        occurred_at TEXT NOT NULL,
        note TEXT
      );

      CREATE INDEX IF NOT EXISTS idx_status_events_app_time
        ON status_events (application_id, occurred_at ASC);

      CREATE TABLE IF NOT EXISTS tts_audio_cache (
        cache_key TEXT PRIMARY KEY,
        model TEXT NOT NULL,
        voice TEXT NOT NULL,
        audio_wav BLOB NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS application_qa_bank (
        id TEXT PRIMARY KEY,
        scope TEXT NOT NULL CHECK (scope IN ('general', 'company_attached')),
        application_id TEXT,
        company TEXT,
        question TEXT NOT NULL,
        answer TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_qa_bank_scope
        ON application_qa_bank (scope, updated_at DESC);

      CREATE TABLE IF NOT EXISTS job_chat_messages (
        id TEXT PRIMARY KEY,
        application_id TEXT NOT NULL REFERENCES job_applications(id) ON DELETE CASCADE,
        role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
        content TEXT NOT NULL,
        extracted_text TEXT,
        image_data_url TEXT,
        created_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_job_chat_app_time
        ON job_chat_messages (application_id, created_at ASC);
    `);

    const cols = new Set(this.db.prepare('PRAGMA table_info(job_applications)').all().map((col) => col.name));
    if (!cols.has('excitement_rating')) {
      this.db.exec('ALTER TABLE job_applications ADD COLUMN excitement_rating INTEGER;');
    }
    if (!cols.has('hr_screen_playbook')) {
      this.db.exec('ALTER TABLE job_applications ADD COLUMN hr_screen_playbook TEXT;');
    }
    if (!cols.has('prepared_draft')) {
      this.db.exec('ALTER TABLE job_applications ADD COLUMN prepared_draft TEXT;');
    }
    if (!cols.has('job_summary')) {
      this.db.exec('ALTER TABLE job_applications ADD COLUMN job_summary TEXT;');
    }
    if (!cols.has('hiring_contact')) {
      this.db.exec('ALTER TABLE job_applications ADD COLUMN hiring_contact TEXT;');
    }
    const chatCols = new Set(this.db.prepare('PRAGMA table_info(job_chat_messages)').all().map((col) => col.name));
    if (!chatCols.has('image_data_url')) {
      this.db.exec('ALTER TABLE job_chat_messages ADD COLUMN image_data_url TEXT;');
    }
  }

  listSourcePreferences() {
    const rows = this.db.prepare('SELECT source_id, enabled FROM job_source_preferences').all();
    return Object.fromEntries(rows.map(row => [row.source_id, Boolean(row.enabled)]));
  }

  listDiscoveryAttempts() {
    const rows = this.db.prepare('SELECT board_key, attempted_at FROM job_discovery_attempts').all();
    return rows.map((row) => ({ boardKey: row.board_key, attemptedAt: row.attempted_at }));
  }

  setSourcePreference(id, enabled) {
    this.db.prepare(`
      INSERT INTO job_source_preferences (source_id, enabled) VALUES (?, ?)
      ON CONFLICT (source_id) DO UPDATE SET enabled = excluded.enabled
    `).run(id, Number(enabled));
  }

  getPragmas() {
    const fk = this.db.prepare('PRAGMA foreign_keys;').get();
    const journal = this.db.prepare('PRAGMA journal_mode;').get();
    const secureDelete = this.db.prepare('PRAGMA secure_delete;').get();
    return {
      foreignKeys: fk?.foreign_keys ?? 0,
      journalMode: String(journal?.journal_mode ?? '').toLowerCase(),
      secureDelete: secureDelete?.secure_delete ?? 0,
    };
  }

  getEventsForApplication(applicationId) {
    return this.db
      .prepare(
        `SELECT id, application_id, from_status, to_status, occurred_at, note
         FROM status_events
         WHERE application_id = ?
         ORDER BY occurred_at ASC, rowid ASC`,
      )
      .all(applicationId);
  }

  listApplications(query = '') {
    const rows = this.db
      .prepare(
        `SELECT id, company, role, job_description, status, location, source_url,
                excitement_rating, hr_screen_playbook, prepared_draft, job_summary, hiring_contact,
                created_at, updated_at, discovered_at, downloaded_at, applied_at
         FROM job_applications
         ORDER BY updated_at DESC, rowid DESC`,
      )
      .all();

    const allEvents = this.db
      .prepare(
        `SELECT id, application_id, from_status, to_status, occurred_at, note
         FROM status_events
         ORDER BY occurred_at ASC, rowid ASC`,
      )
      .all();

    const eventsByApp = new Map();
    for (const event of allEvents) {
      const bucket = eventsByApp.get(event.application_id) ?? [];
      bucket.push(event);
      eventsByApp.set(event.application_id, bucket);
    }

    const hydrated = rows.map((row) => hydrateApplication(row, eventsByApp.get(row.id) ?? []));
    const normalized = normalizeSearch(query);
    if (!normalized) return hydrated;

    const terms = normalized.split(/\s+/).filter(Boolean);
    return hydrated.filter((app) => {
      const haystack = normalizeSearch(
        [app.company, app.role, app.jobDescription, app.location ?? '', app.status].join(' '),
      );
      return terms.every((term) => haystack.includes(term));
    });
  }

  getApplication(id) {
    const row = this.db
      .prepare(
        `SELECT id, company, role, job_description, status, location, source_url,
                excitement_rating, hr_screen_playbook, prepared_draft, job_summary, hiring_contact,
                created_at, updated_at, discovered_at, downloaded_at, applied_at
         FROM job_applications
         WHERE id = ?`,
      )
      .get(id);
    if (!row) return null;
    return hydrateApplication(row, this.getEventsForApplication(id));
  }

  createDiscoveredApplication(input, sourceId) {
    return this.#createApplication(input, sourceId);
  }

  createApplication(input) {
    return this.#createApplication(input);
  }

  #createApplication(input, sourceId) {
    const checked = validateCreatePayload(input);
    if (!checked.ok) {
      const error = new Error(checked.error);
      error.code = checked.code;
      error.status = 400;
      throw error;
    }

    const now = new Date().toISOString();
    const id = `job_${randomUUID()}`;
    const eventId = `evt_${randomUUID()}`;
    const { company, role, jobDescription, status, location, sourceUrl, excitementRating, hrScreenPlaybook, preparedDraft, jobSummary, hiringContact, assistedCapture } = checked.value;
    this.db.exec('BEGIN IMMEDIATE;');
    try {
      const sourceDisabled = sourceId && this.listSourcePreferences()[sourceId] === false;
      if (sourceDisabled || (sourceId && this.db.prepare('SELECT company, role, source_url AS sourceUrl FROM job_applications WHERE source_url IS NOT NULL')
        .all().some((saved) => discoveryKey(saved) === discoveryKey(checked.value)))) {
        this.db.exec('COMMIT;');
        return null;
      }
      if (!sourceId) {
        const existingRows = this.db
          .prepare('SELECT id, company, role, source_url AS sourceUrl FROM job_applications')
          .all();
        const duplicate = findDuplicateJob({ company, role, sourceUrl }, existingRows);
        if (duplicate) {
          const error = new Error(`This job is already on your board (${duplicate.role} at ${duplicate.company}).`);
          error.code = 'DUPLICATE_JOB';
          error.status = 409;
          throw error;
        }
      }
      this.db
        .prepare(
          `INSERT INTO job_applications (
            id, company, role, job_description, status, location, source_url,
            excitement_rating, hr_screen_playbook, prepared_draft, job_summary, hiring_contact,
            created_at, updated_at, discovered_at, downloaded_at, applied_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL)`,
        )
        .run(
          id,
          company,
          role,
          jobDescription,
          status,
          location,
          sourceUrl,
          excitementRating ?? null,
          hrScreenPlaybook ? JSON.stringify(hrScreenPlaybook) : null,
          preparedDraft ? JSON.stringify(preparedDraft) : null,
          jobSummary ?? null,
          hiringContact ? JSON.stringify(hiringContact) : null,
          now,
          now,
          (assistedCapture || sourceId) ? now : null,
        );

      this.db
        .prepare(
          `INSERT INTO status_events (id, application_id, from_status, to_status, occurred_at, note)
           VALUES (?, ?, NULL, ?, ?, ?)`,
        )
        .run(eventId, id, status, now, sourceId ? 'Vaga descoberta automaticamente.' : assistedCapture ? 'Vaga capturada manualmente.' : 'Vaga criada manualmente.');

      this.db.exec('COMMIT;');
    } catch (error) {
      this.db.exec('ROLLBACK;');
      throw error;
    }

    return this.getApplication(id);
  }

  updateApplication(id, input) {
    const existing = this.getApplication(id);
    if (!existing) {
      const error = new Error('Vaga não encontrada.');
      error.code = 'NOT_FOUND';
      error.status = 404;
      throw error;
    }

    const checked = validateUpdatePayload(input, existing);
    if (!checked.ok) {
      const error = new Error(checked.error);
      error.code = checked.code;
      error.status = 400;
      throw error;
    }

    const now = new Date().toISOString();
    const { company, role, jobDescription, location, sourceUrl, excitementRating, hrScreenPlaybook, preparedDraft, jobSummary, hiringContact } = checked.value;
    this.db
      .prepare(
        `UPDATE job_applications
         SET company = ?, role = ?, job_description = ?, location = ?, source_url = ?,
             excitement_rating = ?, hr_screen_playbook = ?, prepared_draft = ?, job_summary = ?, hiring_contact = ?, updated_at = ?
         WHERE id = ?`,
      )
      .run(
        company,
        role,
        jobDescription,
        location,
        sourceUrl,
        excitementRating ?? null,
        hrScreenPlaybook ? JSON.stringify(hrScreenPlaybook) : null,
        preparedDraft ? JSON.stringify(preparedDraft) : null,
        jobSummary ?? null,
        hiringContact ? JSON.stringify(hiringContact) : null,
        now,
        id,
      );

    return this.getApplication(id);
  }

  moveApplicationStatus(id, input) {
    const existing = this.getApplication(id);
    if (!existing) {
      const error = new Error('Vaga não encontrada.');
      error.code = 'NOT_FOUND';
      error.status = 404;
      throw error;
    }

    const checked = validateStatusPayload(input);
    if (!checked.ok) {
      const error = new Error(checked.error);
      error.code = checked.code;
      error.status = 400;
      throw error;
    }

    const { toStatus, note } = checked.value;
    if (existing.status === toStatus) return existing;
    if (isPreparationStatus(toStatus)) {
      throw Object.assign(new Error('Use o fluxo de preparo para registrar esta etapa.'), {
        status: 409, code: 'PREPARATION_REQUIRED',
      });
    }

    const now = new Date().toISOString();
    const eventId = `evt_${randomUUID()}`;
    let nextPlaybook = existing.hrScreenPlaybook ?? null;
    if (toStatus === 'Em preparo' && !nextPlaybook && this.profiles) {
      nextPlaybook = generateHrScreenPlaybook(existing, this.profiles.read(), now);
    }

    this.db.exec('BEGIN IMMEDIATE;');
    try {
      this.db
        .prepare('UPDATE job_applications SET status = ?, hr_screen_playbook = ?, updated_at = ? WHERE id = ?')
        .run(toStatus, nextPlaybook ? JSON.stringify(nextPlaybook) : null, now, id);

      this.db
        .prepare(
          `INSERT INTO status_events (id, application_id, from_status, to_status, occurred_at, note)
           VALUES (?, ?, ?, ?, ?, ?)`,
        )
        .run(eventId, id, existing.status, toStatus, now, note);

      this.db.exec('COMMIT;');
    } catch (error) {
      this.db.exec('ROLLBACK;');
      throw error;
    }

    return this.getApplication(id);
  }

  updatePreparation(id, action) {
    return updateJobPreparation(this.db, this, id, action);
  }

  deleteApplication(id) {
    const result = this.db.prepare('DELETE FROM job_applications WHERE id = ?').run(id);
    if (result.changes === 0) {
      const error = new Error('Vaga não encontrada.');
      error.code = 'NOT_FOUND';
      error.status = 404;
      throw error;
    }
    try {
      this.db.exec('PRAGMA wal_checkpoint(TRUNCATE);');
    } catch {
      // Checkpoint is best-effort when concurrent readers exist.
    }
    return true;
  }

  getCachedTtsAudio(cacheKey) {
    const row = this.db
      .prepare('SELECT audio_wav FROM tts_audio_cache WHERE cache_key = ?')
      .get(cacheKey);
    if (!row?.audio_wav) return null;
    return Buffer.from(row.audio_wav);
  }

  saveCachedTtsAudio({ cacheKey, model, voice, audioWav }) {
    this.db
      .prepare(
        `INSERT INTO tts_audio_cache (cache_key, model, voice, audio_wav, created_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT (cache_key) DO UPDATE SET
           model = excluded.model,
           voice = excluded.voice,
           audio_wav = excluded.audio_wav,
           created_at = excluded.created_at`,
      )
      .run(cacheKey, model, voice, audioWav, new Date().toISOString());
  }

  listQaBank({ applicationId = null, company = null, scope = null } = {}) {
    const rows = this.db
      .prepare(
        `SELECT id, scope, application_id, company, question, answer, created_at, updated_at
         FROM application_qa_bank
         ORDER BY updated_at DESC`,
      )
      .all();
    const normCompany = company ? company.trim().toLowerCase() : null;
    return rows
      .filter((row) => {
        if (scope && row.scope !== scope) return false;
        if (row.scope === 'general') return true;
        if (!applicationId && !normCompany) return true;
        if (applicationId && row.application_id === applicationId) return true;
        if (normCompany && row.company && row.company.trim().toLowerCase() === normCompany) return true;
        return false;
      })
      .map((row) => ({
        id: row.id,
        scope: row.scope,
        applicationId: row.application_id ?? null,
        company: row.company ?? null,
        question: row.question,
        answer: row.answer,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      }));
  }

  saveQaEntry({ scope, applicationId = null, company = null, question, answer }) {
    const cleanScope = scope === 'company_attached' ? 'company_attached' : 'general';
    const cleanQuestion = String(question ?? '').trim().slice(0, 1_000);
    const cleanAnswer = String(answer ?? '').trim().slice(0, 10_000);
    if (!cleanQuestion || !cleanAnswer) {
      const error = new Error('Both question and answer are required.');
      error.code = 'INVALID_QA_ENTRY';
      error.status = 400;
      throw error;
    }
    const id = `qa_${randomUUID()}`;
    const now = new Date().toISOString();
    const cleanAppId = cleanScope === 'company_attached' ? (applicationId ?? null) : null;
    const cleanCompany = cleanScope === 'company_attached' ? (company?.trim() || null) : null;
    this.db
      .prepare(
        `INSERT INTO application_qa_bank (id, scope, application_id, company, question, answer, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(id, cleanScope, cleanAppId, cleanCompany, cleanQuestion, cleanAnswer, now, now);
    return {
      id,
      scope: cleanScope,
      applicationId: cleanAppId,
      company: cleanCompany,
      question: cleanQuestion,
      answer: cleanAnswer,
      createdAt: now,
      updatedAt: now,
    };
  }

  deleteQaEntry(id) {
    this.db.prepare('DELETE FROM application_qa_bank WHERE id = ?').run(id);
  }

  listJobChat(applicationId) {
    return this.db
      .prepare(
        `SELECT id, application_id, role, content, extracted_text, image_data_url, created_at
         FROM job_chat_messages
         WHERE application_id = ?
         ORDER BY created_at ASC`,
      )
      .all(applicationId)
      .map((row) => ({
        id: row.id,
        applicationId: row.application_id,
        role: row.role,
        content: row.content,
        extractedText: row.extracted_text ?? null,
        imageDataUrl: row.image_data_url ?? null,
        createdAt: row.created_at,
      }));
  }

  appendJobChatMessage({ applicationId, role, content, extractedText = null, imageDataUrl = null }) {
    const id = `msg_${randomUUID()}`;
    const now = new Date().toISOString();
    const cleanRole = role === 'assistant' ? 'assistant' : 'user';
    const cleanContent = String(content ?? '').trim().slice(0, 16_000);
    const cleanExtracted = extractedText ? String(extractedText).trim().slice(0, 12_000) : null;
    const cleanImage = typeof imageDataUrl === 'string' && imageDataUrl.startsWith('data:image/') ? imageDataUrl : null;
    this.db
      .prepare(
        `INSERT INTO job_chat_messages (id, application_id, role, content, extracted_text, image_data_url, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(id, applicationId, cleanRole, cleanContent, cleanExtracted, cleanImage, now);
    return {
      id,
      applicationId,
      role: cleanRole,
      content: cleanContent,
      extractedText: cleanExtracted,
      imageDataUrl: cleanImage,
      createdAt: now,
    };
  }

  clearJobChat(applicationId) {
    this.db.prepare('DELETE FROM job_chat_messages WHERE application_id = ?').run(applicationId);
  }

  close() {
    this.db.close();
  }
}
