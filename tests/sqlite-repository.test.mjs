import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, statSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { SqliteStorageRepository } from '../server/db.mjs';
import { JOB_STATUSES } from '../server/validation.mjs';

function makeTempDir() {
  return mkdtempSync(path.join(os.tmpdir(), 'ci-sqlite-test-'));
}

describe('SqliteStorageRepository (SEG-02 + CI-02)', () => {
  it('persists a source choice and timestamps assisted capture in the initial state', () => {
    const dataDir = makeTempDir();
    try {
      const repo = new SqliteStorageRepository({ dataDir });
      let created;
      try {
        assert.deepEqual(repo.listSourcePreferences(), {});
        repo.setSourcePreference('linkedin', false);
        const draft = {
          company: 'Fonte sintética',
          role: 'Vaga sintética',
          jobDescription: 'Descrição sintética.',
          assistedCapture: true,
        };
        assert.throws(() => repo.createApplication(draft), /link da vaga/i);
        created = repo.createApplication({
          ...draft,
          sourceUrl: 'https://jobs.example.test/synthetic',
          status: 'Entrevista',
        });
      } finally {
        repo.close();
      }

      const reopened = new SqliteStorageRepository({ dataDir });
      try {
        assert.deepEqual(reopened.listSourcePreferences(), { linkedin: false });
        const job = reopened.getApplication(created.id);
        assert.equal(job.status, 'Para avaliar');
        assert.equal(job.discoveredAt, job.statusEvents[0].occurredAt);
      } finally {
        reopened.close();
      }
    } finally {
      rmSync(dataDir, { recursive: true, force: true });
    }
  });

  it('enforces private permissions, PRAGMAs, CRUD, search, 8 statuses, reload and cascade delete', () => {
    const tempRoot = makeTempDir();
    const dataDir = path.join(tempRoot, 'private-store');

    try {
      const repo = new SqliteStorageRepository({ dataDir });

      // Permissions: 0700 directory and 0600 database file
      const dirMode = statSync(dataDir).mode & 0o777;
      const dbMode = statSync(repo.dbPath).mode & 0o777;
      assert.equal(dirMode, 0o700);
      assert.equal(dbMode, 0o600);

      // PRAGMAs: foreign_keys=1, journal_mode=wal, secure_delete=1
      const pragmas = repo.getPragmas();
      assert.equal(pragmas.foreignKeys, 1);
      assert.equal(pragmas.journalMode, 'wal');
      assert.equal(pragmas.secureDelete, 1);

      // Create
      const created = repo.createApplication({
        company: 'Nordic Cloud Labs',
        role: 'Engenheira de Software Sênior',
        jobDescription: 'Build resilient TypeScript services with SQLite and WCAG 2.2 AA interfaces.',
        location: 'Remoto · EU',
        sourceUrl: 'https://nordiccloud.example/jobs/1',
      });
      assert.equal(created.status, 'Para avaliar');
      assert.equal(created.statusEvents.length, 1);
      assert.ok(!Number.isNaN(Date.parse(created.statusEvents[0].occurredAt)));

      // Update
      const updated = repo.updateApplication(created.id, {
        role: 'Staff Backend Engineer',
        jobDescription: 'Own local-first SQLite architecture and API security controls.',
      });
      assert.equal(updated.role, 'Staff Backend Engineer');
      assert.equal(updated.company, 'Nordic Cloud Labs');

      // Search (diacritic and case insensitive)
      const byCompany = repo.listApplications('nordic');
      assert.equal(byCompany.length, 1);
      const byJd = repo.listApplications('arquitetura');
      assert.equal(byJd.length, 0);
      const byJdMatch = repo.listApplications('sqlite security');
      assert.equal(byJdMatch.length, 1);

      // Move through all remaining 7 canonical statuses (8 total)
      let current = updated;
      for (const status of JOB_STATUSES.slice(1)) {
        if (status === 'Aguardando confirmação' || status === 'Aplicado') {
          assert.throws(() => repo.moveApplicationStatus(current.id, { toStatus: status }), /fluxo de preparo/i);
          current = repo.updatePreparation(current.id, status === 'Aplicado' ? 'confirm' : 'download');
        } else {
          current = repo.moveApplicationStatus(current.id, { toStatus: status, note: `Transição para ${status}` });
        }
        assert.equal(current.status, status);
      }
      assert.equal(current.statusEvents.length, JOB_STATUSES.length);
      for (let idx = 1; idx < current.statusEvents.length; idx += 1) {
        assert.ok(
          current.statusEvents[idx].occurredAt >= current.statusEvents[idx - 1].occurredAt,
          'statusEvents must be chronological',
        );
      }

      // Close and reopen to prove persistence after reload
      repo.close();
      const reopened = new SqliteStorageRepository({ dataDir });
      const reloaded = reopened.getApplication(created.id);
      assert.ok(reloaded);
      assert.equal(reloaded.role, 'Staff Backend Engineer');
      assert.equal(reloaded.status, 'Rejeitada');
      assert.equal(reloaded.statusEvents.length, 8);

      // Delete cascades to status_events
      reopened.deleteApplication(created.id);
      assert.equal(reopened.getApplication(created.id), null);
      assert.equal(reopened.getEventsForApplication(created.id).length, 0);
      reopened.close();

      // Reopen again to confirm deletion survives restart
      const afterDelete = new SqliteStorageRepository({ dataDir });
      assert.equal(afterDelete.listApplications().length, 0);
      assert.equal(afterDelete.getEventsForApplication(created.id).length, 0);
      afterDelete.close();
    } finally {
      rmSync(tempRoot, { recursive: true, force: true });
    }
  });
});
