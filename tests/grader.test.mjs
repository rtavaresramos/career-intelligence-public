import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { SqliteStorageRepository } from '../server/db.mjs';
import { evaluateDocuments, combineScores, roundScore } from '../src/domain/grader/scorer.ts';
import { goldenResults, jobDescription, syntheticCv } from './grader-fixtures.mjs';

test('golden thresholds, weighting, scaling and deterministic reports', () => {
  const result = goldenResults();
  assert.deepEqual(result.thresholds, [
    [49.99,'Desalinhado'],[50,'Review needed'],[69.99,'Review needed'],
    [70,'Bom'],[84.99,'Bom'],[85,'Pronto'],
  ]);
  assert.equal(result.combined, 75);
  assert.equal(result.rescaled, 16);
  assert.deepEqual(result.charBounds, ['jobDescription', ['complete', 2], ['complete', 2], ['complete', 1]]);
  assert.deepEqual(result, goldenResults());
  const { report } = result.outcome;
  assert.equal(report.status, 'complete');
  assert.equal(report.score.dimensions.reduce((sum, item) => sum + item.maxPoints, 0), 100);
  const cv = report.documents.cv;
  assert.deepEqual(cv.contact_metadata, { hasName: true, hasValidEmail: true, hasPhoneOrProfessionalLink: true, hasLocationOrRemote: true });
  assert.deepEqual(cv.skills_and_requirements.missingFromDocument, [{ canonical_term: 'PostgreSQL', jdPriority: 'nice_to_have' }]);
  assert.deepEqual(cv.skills_and_requirements.matched[0], {
    canonical_term: 'TypeScript', jdPriority: 'must_have', matched_variant: 'TS',
    section: 'experience', excerpt: '- Construí produtos com TS e React para mais de 200 clientes de teste.',
  });
  assert.equal(cv.score.dimensions[3].points, 10);
  assert.doesNotMatch(JSON.stringify(cv.skills_and_requirements), /contato@|Pessoa Sintetica|example-sintetico/);
  const combined = evaluateDocuments({ jobDescription, documents: { cv: syntheticCv, letter: 'Escrevi sobre React para uma equipe.' } });
  const { cv: combinedCv, letter } = combined.report.documents;
  const points = (dimension) => dimension.reduce((sum, value) => sum + value.points, 0);
  assert.equal(combined.report.score.overall, roundScore(combineScores(points(combinedCv.score.dimensions), points(letter.score.dimensions))));
});

test('finds the Go skill after the English verb without treating the verb as a skill', () => {
  const jobDescription = 'Requirements: Go. We are looking for a developer to deliver services for our product team.';
  const verb = 'Helped the team go from a prototype to production';
  const evidence = `- ${verb} using Go.`;
  const evaluate = (bullet) => evaluateDocuments({ jobDescription, documents: { cv: `Experience\n${bullet}` } }).report.documents.cv;

  assert.deepEqual(evaluate(evidence).skills_and_requirements.matched, [{
    canonical_term: 'Go', jdPriority: 'must_have', matched_variant: 'Go', section: 'experience', excerpt: evidence,
  }]);
  assert.deepEqual(evaluate(`- ${verb}.`).skills_and_requirements.missingFromDocument, [
    { canonical_term: 'Go', jdPriority: 'must_have' },
  ]);
});

test('partial reports keep diagnostics and omit incomparable scores', () => {
  const jd = 'Procuramos um profissional capaz de orientar as operações com experiência ampla.\n- Fotometria';
  const { report } = evaluateDocuments({ jobDescription: jd, documents: { cv: syntheticCv } });
  assert.equal(report.status, 'partial');
  assert.equal(report.score.overall, null);
  assert.equal(report.score.band, null);
  assert.ok(report.documents.cv.checklist.length > 10);
  assert.deepEqual(report.documents.cv.skills_and_requirements.uncatalogedTerms, ['Fotometria']);

  const mixed = evaluateDocuments({ jobDescription, documents: { cv: syntheticCv, letter: 'teste@exemplo.test' } });
  assert.equal(mixed.report.documents.cv.status, 'complete');
  assert.equal(mixed.report.documents.letter.status, 'partial');
  assert.equal(mixed.report.score.overall, null);
  assert.equal(mixed.report.score.combinedFormula, null);
});

test('immutable saved reports, reference erasure, restart and job cascade', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'ci-evaluation-test-'));
  let db;
  try {
    db = new SqliteStorageRepository({ dataDir: dir });
    const job = db.createApplication({ company: 'Empresa fictícia', role: 'Engenheiro de software', jobDescription });
    const profile = db.profiles.change({ type: 'document', kind: 'cv', title: 'Primeira versão', text: syntheticCv });
    const cvId = profile.documents[0].id;
    const saved = db.evaluations.add(job.id, { jobDescription, documents: { cv: { versionId: cvId } } });
    const secondVersion = db.profiles.change({ type: 'document', kind: 'cv', title: 'Segunda versão', text: 'Construí serviços com React.' });
    const second = db.evaluations.add(job.id, { jobDescription, documents: { cv: { versionId: secondVersion.documents[0].id } } });
    assert.equal(saved.documentVersions.cv, cvId);
    assert.notEqual(saved.id, second.id);
    assert.throws(() => db.evaluations.add(job.id, { jobDescription: 'curta', documents: { cv: { versionId: cvId } } }), { status: 400 });
    assert.throws(() => db.evaluations.add(job.id, { jobDescription, documents: { letter: { versionId: cvId } } }), { status: 409 });
    db.close();
    db = new SqliteStorageRepository({ dataDir: dir });
    assert.deepEqual(db.evaluations.list(job.id), [second, saved]);
    db.profiles.change({ type: 'erase' }, () => db.eraseProfileReferences());
    assert.deepEqual(db.evaluations.list(job.id), []);
    for (const file of readdirSync(dir)) {
      assert.equal(readFileSync(path.join(dir, file)).includes('contato@exemplo.test'), false, file);
      assert.equal(readFileSync(path.join(dir, file)).includes('mais de 200 clientes de teste'), false, file);
    }
    db.evaluations.add(job.id, { jobDescription, documents: { cv: { text: syntheticCv } } });
    db.deleteApplication(job.id);
    assert.throws(() => db.evaluations.list(job.id), { status: 404 });
    assert.equal(db.db.prepare('SELECT count(*) AS total FROM evaluation_snapshots').get().total, 0);
  } finally {
    db?.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
