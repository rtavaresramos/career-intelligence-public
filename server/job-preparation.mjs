import { randomUUID } from 'node:crypto';
import { preparationTransition } from '../src/domain/application-preparation.ts';
import { generateHrScreenPlaybook } from '../src/domain/hr-screen-playbook.ts';

export function updateJobPreparation(db, repository, id, action) {
  db.exec('BEGIN IMMEDIATE;');
  try {
    const job = repository.getApplication(id);
    if (!job) {
      throw Object.assign(new Error('Vaga não encontrada.'), { status: 404, code: 'NOT_FOUND' });
    }
    const now = new Date().toISOString();
    const result = preparationTransition(job, action, now);
    if ('error' in result) {
      throw Object.assign(new Error(result.error), { status: 409, code: 'PREPARATION_REQUIRED' });
    }
    if (result.transition) {
      const { status, downloadedAt, appliedAt, note } = result.transition;
      let nextPlaybook = job.hrScreenPlaybook ?? null;
      if (status === 'Em preparo' && !nextPlaybook && repository.profiles) {
        nextPlaybook = generateHrScreenPlaybook(job, repository.profiles.read(), now);
      }
      db.prepare(`UPDATE job_applications
        SET status = ?, updated_at = ?, downloaded_at = ?, applied_at = ?, hr_screen_playbook = ?
        WHERE id = ?`).run(
        status,
        now,
        downloadedAt,
        appliedAt,
        nextPlaybook ? JSON.stringify(nextPlaybook) : null,
        id,
      );
      db.prepare(`INSERT INTO status_events (id, application_id, from_status, to_status, occurred_at, note)
        VALUES (?, ?, ?, ?, ?, ?)`).run(`evt_${randomUUID()}`, id, job.status, status, now, note);
    }
    db.exec('COMMIT;');
  } catch (error) {
    db.exec('ROLLBACK;');
    throw error;
  }
  return repository.getApplication(id);
}
