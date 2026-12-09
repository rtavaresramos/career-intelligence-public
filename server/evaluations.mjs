import { availableDocumentVersions } from '../src/domain/grader/document-versions.ts';
import { randomUUID } from 'node:crypto';
import { evaluateDocuments } from '../src/domain/grader/scorer.ts';

function reject(status, code, message) {
  throw Object.assign(new Error(message), { status, code });
}

export function createEvaluationStore(db, repository) {
  db.exec(`
      CREATE TABLE IF NOT EXISTS evaluation_snapshots (
        id TEXT PRIMARY KEY,
        application_id TEXT NOT NULL REFERENCES job_applications(id) ON DELETE CASCADE,
        evaluated_at TEXT NOT NULL,
        document_versions TEXT NOT NULL,
        report TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_evaluation_application_time
        ON evaluation_snapshots(application_id, evaluated_at DESC);
  `);
  const list = db.prepare('SELECT * FROM evaluation_snapshots WHERE application_id = ? ORDER BY evaluated_at DESC, rowid DESC');
  const save = db.prepare('INSERT INTO evaluation_snapshots (id, application_id, evaluated_at, document_versions, report) VALUES (?, ?, ?, ?, ?)');
  const erase = db.prepare('DELETE FROM evaluation_snapshots');
  const countAllStmt = db.prepare('SELECT COUNT(*) AS total FROM evaluation_snapshots');
  function getJob(id) {
    const job = repository.getApplication(id);
    if (!job) reject(404, 'NOT_FOUND', 'Vaga não encontrada.');
    return job;
  }
  return {
    list(id) {
      getJob(id);
      return list.all(id).map(row => ({
        id: row.id, applicationId: row.application_id, evaluatedAt: row.evaluated_at,
        documentVersions: JSON.parse(row.document_versions), report: JSON.parse(row.report),
      }));
    },
    add(id, payload) {
      db.exec('BEGIN IMMEDIATE;');
      try {
        const job = getJob(id);
        const documents = {};
        const sources = {};
        const documentVersions = {};
        const profile = repository.profiles.read();
        if (profile.cleanupPending) reject(409, 'CLEANUP_PENDING', 'Conclua a limpeza dos dados antes de salvar outra análise.');
        if (!payload || typeof payload.jobDescription !== 'string' || !payload.documents || Array.isArray(payload.documents) || typeof payload.documents !== 'object') reject(400, 'INVALID_EVALUATION', 'Informe a descrição e os documentos para analisar.');
        for (const kind of ['cv', 'letter']) {
          const input = payload.documents[kind];
          if (input === undefined) continue;
          if (typeof input?.versionId === 'string' && input.text === undefined) {
            const document = availableDocumentVersions(profile).find(entry => entry.id === input.versionId && entry.kind === kind);
            if (!document) reject(409, 'DOCUMENT_UNAVAILABLE', 'O documento selecionado não está disponível. Escolha outro ou cole o texto.');
            documents[kind] = document.text;
            sources[kind] = document.sourceKind;
            documentVersions[kind] = document.id;
          } else if (typeof input?.text === 'string' && input.versionId === undefined) {
            documents[kind] = input.text;
            sources[kind] = input.sourceKind;
          } else {
            reject(400, 'INVALID_EVALUATION', 'Selecione um documento ou cole o texto.');
          }
        }
        const outcome = evaluateDocuments({ jobDescription: payload.jobDescription, documents, sources, company: job.company, role: job.role });
        if (!outcome.ok) reject(400, 'INVALID_EVALUATION', outcome.message);
        const snapshot = { id: randomUUID(), applicationId: id, evaluatedAt: new Date().toISOString(), documentVersions, report: outcome.report };
        save.run(snapshot.id, id, snapshot.evaluatedAt, JSON.stringify(documentVersions), JSON.stringify(snapshot.report));
        db.exec('COMMIT;');
        return snapshot;
      } catch (error) {
        db.exec('ROLLBACK;');
        throw error;
      }
    },
    erase() {
      erase.run();
    },
    countAll() {
      return countAllStmt.get()?.total ?? 0;
    },
  };
}
