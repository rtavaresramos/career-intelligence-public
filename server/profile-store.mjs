import { rmSync } from 'node:fs';
import path from 'node:path';
import { checkPdfSignature, PDF_LIMITS, pdfError } from '../src/domain/pdf/contract.ts';
import { applyProfileChange, emptyProfileState, normalizeProfileEvidence } from '../src/domain/profile.ts';

const AUXILIARY_DIRECTORIES = ['profile-cache', 'profile-temp'];

export function createProfileStore(db, dataDir, remove = rmSync) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS profile_state (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      state TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS profile_original_pdfs (
      document_id TEXT PRIMARY KEY,
      bytes BLOB NOT NULL
    );
  `);
  const readRow = db.prepare('SELECT state FROM profile_state WHERE id = 1');
  const writeRow = db.prepare(`
    INSERT INTO profile_state (id, state) VALUES (1, ?)
    ON CONFLICT (id) DO UPDATE SET state = excluded.state
  `);
  const readOriginal = db.prepare('SELECT bytes FROM profile_original_pdfs WHERE document_id = ?');
  const writeOriginal = db.prepare('INSERT OR REPLACE INTO profile_original_pdfs (document_id, bytes) VALUES (?, ?)');
  const deleteOriginal = db.prepare('DELETE FROM profile_original_pdfs WHERE document_id = ?');
  const deleteOriginals = db.prepare('DELETE FROM profile_original_pdfs');
  const read = () => {
    const row = readRow.get();
    return row ? normalizeProfileEvidence(JSON.parse(row.state)) : emptyProfileState();
  };

  function change(action, eraseReferences) {
    const erasing = action?.type === 'erase';
    db.exec('BEGIN IMMEDIATE;');
    let state;
    try {
      const previous = read();
      state = applyProfileChange(previous, action);
      if (action?.type === 'removeDocument') deleteOriginal.run(action.id);
      if (action?.originalPdf !== undefined) {
        const { name, base64 } = action.originalPdf ?? {};
        const document = action.type === 'updateDocument'
          ? state.documents.find((item) => item.id === action.id)
          : (action.type === 'document' || (action.type === 'save' && action.baseCv?.trim()))
            && state.documents[0]?.id !== previous.documents[0]?.id && state.documents[0];
        if (!document || document.sourceKind !== 'pdf' || typeof name !== 'string'
          || !name.trim() || name.length > 255 || typeof base64 !== 'string') {
          throw pdfError('PDF_INVALID');
        }
        if (base64.length > Math.ceil(PDF_LIMITS.bytes / 3) * 4) throw pdfError('PDF_SIZE');
        const bytes = Buffer.from(base64, 'base64');
        if (bytes.length > PDF_LIMITS.bytes) throw pdfError('PDF_SIZE');
        if (bytes.toString('base64') !== base64) throw pdfError('PDF_INVALID');
        checkPdfSignature(bytes);
        writeOriginal.run(document.id, bytes);
        document.originalPdfName = name.trim();
      }
      if (erasing) {
        eraseReferences();
        deleteOriginals.run();
        state.cleanupPending = true;
      }
      writeRow.run(JSON.stringify(state));
      db.exec('COMMIT;');
    } catch (error) {
      db.exec('ROLLBACK;');
      throw error;
    }

    if (!erasing) return state;
    try {
      for (const dir of AUXILIARY_DIRECTORIES) remove(path.join(dataDir, dir), { recursive: true, force: true });
      const checkpoint = db.prepare('PRAGMA wal_checkpoint(TRUNCATE);').get();
      if (checkpoint.busy) return state;
      const cleaned = { ...state, cleanupPending: false };
      writeRow.run(JSON.stringify(cleaned));
      return cleaned;
    } catch {
      // The next deletion request resumes cleanup; no personal data in the pending indicator.
      return state;
    }
  }

  return { read, change, originalPdf: (id) => readOriginal.get(id)?.bytes };
}
