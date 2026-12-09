import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyProfileChange, emptyProfileState } from '../src/domain/profile.ts';
import {
  formatProfilePreferences,
  profileSalaryFloor,
  readLegacySalary,
  readLegacyWork,
  suggestSalaryCurrencies,
} from '../src/domain/profile-preferences.ts';
import { createDeclaredJobPriority } from '../src/domain/declared-job-priorities.ts';
import { parseSalaryInfo } from '../src/domain/preference-features.ts';

test('suggests the local currency and keeps currencies recognized in CV history available', () => {
  assert.deepEqual(suggestSalaryCurrencies('Berlim', 'São Paulo, Brasil\nBerlin, Deutschland'), {
    suggested: 'EUR',
    options: ['EUR', 'BRL'],
  });
  assert.equal(suggestSalaryCurrencies('', 'Brasil e Alemanha').suggested, '');
});

test('keeps legacy declarations on an unrelated save and prefills recognizable entries for editing', () => {
  const state = emptyProfileState();
  const profile = { ...state.profile, locationFilter: 'Berlim, híbrido ou home office', salaryRange: '70 mil euros' };
  const next = applyProfileChange(state, { type: 'save', profile });
  assert.deepEqual(next.profile, profile);
  assert.deepEqual(readLegacyWork(profile.locationFilter), { location: 'Berlim', modalities: ['remoto', 'hibrido'] });
  assert.deepEqual(readLegacySalary(profile.salaryRange), { minimum: '70000', maximum: '', currency: 'EUR', period: '' });
  assert.deepEqual(profileSalaryFloor({ salaryRange: 'R$ 18.000/mês' }), { amount: 18000, currency: 'BRL', period: 'month' });
});

test('saves currency and interval explicitly and rejects malformed or reversed ranges', () => {
  const state = emptyProfileState();
  const salaryPreference = { minimum: '70000', maximum: '95000', currency: 'CHF', period: 'year' };
  const profile = { ...state.profile, salaryPreference, workPreference: { location: 'Berlim', modalities: ['hibrido', 'remoto'] } };
  const next = applyProfileChange(state, { type: 'save', profile });
  assert.deepEqual(profileSalaryFloor(next.profile), { amount: 70000, currency: 'CHF', period: 'year' });
  assert.match(formatProfilePreferences(next.profile), /Berlim.*Remote or Hybrid.*per year/);
  assert.deepEqual(parseSalaryInfo('CHF 60k–65k per year'), { min: 60000, max: 65000, currency: 'CHF', period: 'year' });
  for (const bad of [{ maximum: '65000' }, { minimum: '70 mil' }, { currency: '' }, { period: '' }]) {
    assert.throws(() => applyProfileChange(state, { type: 'save', profile: { ...profile, salaryPreference: { ...salaryPreference, ...bad } } }));
  }
});

test('uses both selected modalities and matches the selected city independently', () => {
  const priority = createDeclaredJobPriority('', '', { location: 'Berlim', modalities: ['hibrido', 'remoto'] });
  const job = { role: 'Analista', location: 'Berlin, Germany' };
  assert.equal(priority({ ...job, jobDescription: 'Hybrid' }), 10);
  assert.equal(priority({ ...job, jobDescription: 'Remote' }), 10);
  assert.equal(priority({ ...job, jobDescription: 'On-site' }), 5);
  assert.equal(priority({ ...job, location: 'Paris, France', jobDescription: 'On-site' }), 0);
});
