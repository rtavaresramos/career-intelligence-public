import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { test } from 'node:test';
import { combineScores, evaluateDocuments, roundScore } from '../src/domain/grader/scorer.ts';
import {
  buildAuditExport,
  buildExportFilename,
  formatAuditExportJson,
  formatAuditExportMarkdown,
  validateAuditExport,
} from '../src/domain/grader/export-report.ts';
import { jobDescription, syntheticCv } from './grader-fixtures.mjs';

const cleanLetterForAcme = `Nome: Pessoa Sintetica
contato@exemplo.test
Remoto
https://github.com/example-sintetico/typescript
À equipe Acme Sintetica,
Resumo
Escrevi esta carta para a vaga na Acme Sintetica destacando minha experiência com TypeScript e React em produtos web.
Experiência
- Construí APIs com TypeScript e React para mais de 200 clientes de teste.
Competências
TypeScript, React, SQLite
Formação
Curso de engenharia de software`;

const hygieneOf = (dimensions) => dimensions.find((d) => d.id === 'hygiene_consistency')?.points;

test('cross-check blocks 10/10 in hygiene_consistency when letter cites a different company than target job', () => {
  const wrongCompanyLetter = cleanLetterForAcme.replace(/Acme Sintetica/g, 'Beta Ficticia');
  const outcome = evaluateDocuments({
    jobDescription,
    company: 'Acme Sintetica',
    role: 'Engenheiro de software',
    documents: { cv: syntheticCv, letter: wrongCompanyLetter },
  });
  assert.equal(outcome.ok, true);
  const { report } = outcome;
  assert.ok(hygieneOf(report.score.dimensions) < 10, 'combined hygiene_consistency must be < 10');
  assert.ok(hygieneOf(report.documents.letter.score.dimensions) < 10);
  const cross = report.crossChecks?.find((item) => item.id === 'hygiene_cross_check');
  assert.equal(cross?.status, 'review');
  assert.ok(cross?.remediation);
  assert.ok(cross?.evidence.some((ev) => ev.source === 'letter' && ev.excerpt.includes('Beta Ficticia')));
  assert.ok(report.documents.letter.checklist.some((item) => item.id === 'hygiene_cross_check' && item.status === 'review'));
});

test('Arc and Arctic are distinct companies even when one name contains the other', () => {
  const letter = cleanLetterForAcme.replace(/Acme Sintetica/g, 'Arctic');
  const outcome = evaluateDocuments({ jobDescription, company: 'Arc', documents: { cv: syntheticCv, letter } });
  assert.equal(outcome.ok, true);
  const { report } = outcome;
  assert.ok(hygieneOf(report.score.dimensions) < 10);
  assert.equal(report.crossChecks[0].status, 'review');
  assert.ok(report.crossChecks[0].evidence.some(entry => entry.excerpt === 'À equipe Arctic,'));
});

test('generic English salutations preserve full hygiene without masking a named company', () => {
  const baseLetter = cleanLetterForAcme.replace('Escrevi esta carta para a vaga na Acme Sintetica', 'Escrevi esta carta');
  for (const salutation of ['Dear Recruiter,', 'Dear Hiring Team,', 'Dear Recruiting Manager,']) {
    const letter = baseLetter.replace('À equipe Acme Sintetica,', salutation);
    const outcome = evaluateDocuments({ jobDescription, company: 'Arc', documents: { cv: syntheticCv, letter } });
    assert.equal(outcome.ok, true);
    assert.equal(outcome.report.crossChecks[0].status, 'pass');
    assert.equal(hygieneOf(outcome.report.score.dimensions), 10);
  }

  const letter = baseLetter.replace('À equipe Acme Sintetica,', 'Dear Hiring Team at Arctic,');
  const outcome = evaluateDocuments({ jobDescription, company: 'Arc', documents: { cv: syntheticCv, letter } });
  assert.equal(outcome.ok, true);
  assert.equal(outcome.report.crossChecks[0].status, 'review');
  assert.ok(outcome.report.crossChecks[0].evidence.some(entry => entry.excerpt === 'Dear Hiring Team at Arctic,'));
});

test('English team vocatives recognize the named company', () => {
  const baseLetter = cleanLetterForAcme.replace('Escrevi esta carta para a vaga na Acme Sintetica', 'Escrevi esta carta');
  for (const salutation of ['Dear Arc Team,', 'Dear Recruiting Team at Arc,']) {
    const letter = baseLetter.replace('À equipe Acme Sintetica,', salutation);
    const outcome = evaluateDocuments({ jobDescription, company: 'Arc', documents: { cv: syntheticCv, letter } });
    assert.equal(outcome.ok, true);
    assert.equal(outcome.report.crossChecks[0].status, 'pass');
    assert.equal(hygieneOf(outcome.report.score.dimensions), 10);
  }

  const letter = baseLetter.replace('À equipe Acme Sintetica,', 'Dear Arctic Team,');
  const outcome = evaluateDocuments({ jobDescription, company: 'Arc', documents: { cv: syntheticCv, letter } });
  assert.equal(outcome.ok, true);
  assert.equal(outcome.report.crossChecks[0].status, 'review');
  assert.ok(outcome.report.crossChecks[0].evidence.some(entry => entry.excerpt === 'Dear Arctic Team,'));
});

test('company comparison accepts accent and terminal legal-suffix variants', () => {
  const letter = cleanLetterForAcme.replace(/Acme Sintetica/g, 'Arc');
  for (const company of ['Árc, Inc.', 'Arc LLC', 'Arc S.A.']) {
    const outcome = evaluateDocuments({ jobDescription, company, documents: { cv: syntheticCv, letter } });
    assert.equal(outcome.ok, true);
    assert.equal(outcome.report.crossChecks[0].status, 'pass');
    assert.equal(hygieneOf(outcome.report.score.dimensions), 10);
  }
});

test('cross-check blocks 10/10 when CV and letter cite conflicting companies even without job company', () => {
  const cvAlpha = `${syntheticCv}\nObjetivo: contribuir com a Empresa Alfa em serviços web.`;
  const letterBeta = cleanLetterForAcme.replace(/Acme Sintetica/g, 'Empresa Beta');
  const outcome = evaluateDocuments({
    jobDescription,
    documents: { cv: cvAlpha, letter: letterBeta },
  });
  assert.equal(outcome.ok, true);
  const { report } = outcome;
  assert.ok(hygieneOf(report.score.dimensions) < 10);
  const cross = report.crossChecks?.find((item) => item.id === 'hygiene_cross_check');
  assert.equal(cross?.status, 'review');
  assert.ok(cross?.evidence.some((ev) => ev.source === 'cv' && ev.excerpt.includes('Empresa Alfa')));
  assert.ok(cross?.evidence.some((ev) => ev.source === 'letter' && ev.excerpt.includes('Empresa Beta')));
  const sum = (dims) => dims.reduce((acc, item) => acc + item.points, 0);
  assert.equal(
    report.score.overall,
    roundScore(combineScores(sum(report.documents.cv.score.dimensions), sum(report.documents.letter.score.dimensions))),
  );
});

test('cross-check blocks 10/10 for placeholders ([Empresa], TODO, {{empresa}}) with literal excerpt', () => {
  for (const token of ['[Empresa]', 'TODO', '{{empresa}}']) {
    const letterWithPlaceholder = cleanLetterForAcme.replace('Acme Sintetica', token);
    const outcome = evaluateDocuments({
      jobDescription,
      company: 'Acme Sintetica',
      documents: { cv: syntheticCv, letter: letterWithPlaceholder },
    });
    assert.equal(outcome.ok, true);
    const { report } = outcome;
    assert.ok(hygieneOf(report.score.dimensions) < 10, `expected < 10 for ${token}`);
    const cross = report.crossChecks?.find((item) => item.id === 'hygiene_cross_check');
    assert.equal(cross?.status, 'review');
    assert.ok(cross?.evidence.some((ev) => ev.source === 'letter' && ev.excerpt.includes(token)), `literal excerpt missing for ${token}`);
  }
});

test('coherent CV and letter without placeholders pass cross-check with 10/10 hygiene and p95 <= 2s', () => {
  const samples = [];
  let firstReport = null;
  for (let i = 0; i < 20; i++) {
    const start = performance.now();
    const outcome = evaluateDocuments({
      jobDescription,
      company: 'Acme Sintetica',
      role: 'Engenheiro de software',
      documents: { cv: syntheticCv, letter: cleanLetterForAcme },
    });
    samples.push(performance.now() - start);
    assert.equal(outcome.ok, true);
    if (!firstReport) firstReport = outcome.report;
    else assert.deepEqual(outcome.report, firstReport);
  }
  samples.sort((a, b) => a - b);
  const p95 = samples[Math.floor(samples.length * 0.95) - 1];
  assert.ok(p95 <= 2000, `p95 exceeded 2000ms: ${p95}`);
  assert.equal(hygieneOf(firstReport.score.dimensions), 10);
  assert.equal(firstReport.crossChecks?.[0]?.status, 'pass');
});

test('auditable JSON and Markdown exports validate contract, match UI scores, and segregate contact_metadata', () => {
  const wrongCompanyLetter = cleanLetterForAcme.replace('Acme Sintetica', '{{empresa}}');
  const outcome = evaluateDocuments({
    jobDescription,
    company: 'Acme Sintetica',
    role: 'Engenheiro de software',
    documents: { cv: syntheticCv, letter: wrongCompanyLetter },
  });
  assert.equal(outcome.ok, true);
  const options = { company: 'Acme Sintetica', role: 'Engenheiro de software', exportedAt: '2026-11-27T18:00:00.000Z' };

  const jsonText = formatAuditExportJson(outcome.report, options);
  const parsed = JSON.parse(jsonText);
  const validated = validateAuditExport(parsed);
  assert.equal(validated.ok, true);

  assert.equal(parsed.schemaVersion, outcome.report.schemaVersion);
  assert.equal(parsed.rubric_version, outcome.report.rubric_version);
  assert.equal(parsed.taxonomyVersion, outcome.report.taxonomyVersion);
  assert.equal(parsed.exportedAt, options.exportedAt);
  assert.deepEqual(parsed.score, outcome.report.score);
  assert.equal('contact_metadata' in parsed.documents.cv, false);
  assert.equal('contact_metadata' in parsed.documents.letter, false);
  assert.deepEqual(parsed.contact_metadata.cv, outcome.report.documents.cv.contact_metadata);
  assert.ok(parsed.provenance.length > 0);
  assert.ok(parsed.provenance.some((entry) => entry.excerpt.includes('{{empresa}}')));
  assert.doesNotMatch(jsonText, /contato@|Pessoa Sintetica|example-sintetico/);

  const mdText = formatAuditExportMarkdown(outcome.report, options);
  assert.match(mdText, new RegExp(`schemaVersion.*${outcome.report.schemaVersion}`));
  assert.match(mdText, new RegExp(`rubric_version.*${outcome.report.rubric_version}`));
  assert.match(mdText, new RegExp(`taxonomyVersion.*${outcome.report.taxonomyVersion}`));
  assert.match(mdText, /2026-11-27T18:00:00\.000Z/);
  assert.match(mdText, /Analysis criteria \(5 dimensions\)/);
  assert.match(mdText, /Cross-check/);
  assert.match(mdText, /Provenance matrix/);
  assert.doesNotMatch(mdText, /contato@|Pessoa Sintetica|example-sintetico/);

  assert.equal(buildExportFilename('md', options), 'analise-curriculo-acme-sintetica-2026-11-27.md');
  assert.equal(buildExportFilename('json', options), 'analise-curriculo-acme-sintetica-2026-11-27.json');
});

test('validateAuditExport rejects invalid payloads and supports partial reports', () => {
  const invalid = validateAuditExport({ schemaVersion: '', rubric_version: '1.0.0' });
  assert.equal(invalid.ok, false);
  assert.ok(invalid.errors.length >= 3);

  const partialJd = 'Procuramos um profissional capaz de orientar as operações com experiência ampla.\n- Fotometria';
  const partialOutcome = evaluateDocuments({ jobDescription: partialJd, documents: { cv: syntheticCv } });
  assert.equal(partialOutcome.ok, true);
  const payload = buildAuditExport(partialOutcome.report, { exportedAt: '2026-11-27T18:05:00.000Z' });
  assert.equal(validateAuditExport(payload).ok, true);
  const md = formatAuditExportMarkdown(partialOutcome.report, { exportedAt: '2026-11-27T18:05:00.000Z' });
  assert.match(md, /Partial analysis/);
});

test('audit export rejects malformed nested data, invalid dates and unsegregated contact fields', () => {
  const outcome = evaluateDocuments({ jobDescription, documents: { cv: syntheticCv } });
  assert.equal(outcome.ok, true);
  const payload = buildAuditExport(outcome.report, { exportedAt: '2026-11-27T18:05:00.000Z' });

  const badTimestamp = { ...payload, exportedAt: '27 Nov 2026' };
  const documentContactLeak = structuredClone(payload);
  documentContactLeak.documents.cv.contact_metadata = { email: 'contato@exemplo.test' };
  const malformedEvidence = structuredClone(payload);
  malformedEvidence.documents.cv.checklist[0].evidence = [{ source: 'cv' }];
  const duplicateDim = structuredClone(payload);
  duplicateDim.score.dimensions.push(duplicateDim.score.dimensions[0]);

  for (const invalid of [badTimestamp, documentContactLeak, malformedEvidence, duplicateDim]) {
    assert.equal(validateAuditExport(invalid).ok, false);
  }
});
