import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compareJobPreferences } from '../src/domain/job-preference-match.ts';
import { emptyProfileState } from '../src/domain/profile.ts';

const profile = {
  ...emptyProfileState().profile,
  targetRoles: ['Product Designer', 'Data Engineer'],
  workPreference: { location: 'Berlim', modalities: ['hibrido', 'remoto'] },
  salaryPreference: { minimum: '70000', maximum: '', currency: 'EUR', period: 'year' },
};

test('matches declared preferences across aliases and flags a salary range that overlaps the floor', () => {
  const result = compareJobPreferences({
    role: 'Senior Dateningenieur',
    location: 'Berlin, Germany (Hybrid)',
    jobDescription: 'Salary EUR 65k–80k per year.',
  }, profile);
  assert.equal(result.percentage, 93);
  assert.equal(result.compared, 4);
  assert.deepEqual(result.criteria.map(({ outcome }) => outcome), ['match', 'match', 'match', 'partial']);
});

test('excludes absent or incomparable details and shows the coverage', () => {
  const result = compareJobPreferences({
    role: 'Data Engineer',
    location: 'Remote',
    jobDescription: 'Salary USD 65k–80k per year.',
  }, profile);
  assert.equal(result.percentage, 100);
  assert.equal(result.compared, 2);
  assert.deepEqual(result.criteria.map(({ outcome }) => outcome), ['match', 'match', 'unknown', 'unknown']);
  assert.equal(compareJobPreferences({ role: '', jobDescription: '' }, profile).percentage, null);
});

test('compares explicit mismatches and leaves a blank profile unscored', () => {
  const job = { role: 'Brand Manager', location: 'Hamburg', jobDescription: 'On-site. EUR 60k per year.' };
  assert.equal(compareJobPreferences(job, profile).percentage, 0);
  assert.equal(compareJobPreferences(job, emptyProfileState().profile).percentage, null);
});
