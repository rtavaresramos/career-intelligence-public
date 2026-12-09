import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { SqliteStorageRepository } from '../server/db.mjs';
import { DemoStorageAdapter } from '../src/adapters/demo-storage.ts';
import {
  buildPreferenceSignalInput,
  extractJobFeatures,
  parseDeclaredSalaryFloor,
  rankApplications,
  summarizePreferences,
} from '../src/domain/preferences.ts';

function makeJob(overrides) {
  const id = overrides.id ?? 'job-1';
  const now = overrides.updatedAt ?? '2026-11-27T10:00:00.000Z';
  return {
    id,
    company: overrides.company ?? 'Synthetic Corp',
    role: overrides.role ?? 'Senior Frontend Engineer',
    jobDescription: overrides.jobDescription ?? 'React, TypeScript and Tailwind CSS.',
    status: overrides.status ?? 'Para avaliar',
    location: overrides.location ?? 'Remoto · Brasil',
    createdAt: now,
    updatedAt: now,
    statusEvents: [],
  };
}

function makeSignal(id, job, decision, reason = null) {
  return {
    id,
    ...buildPreferenceSignalInput(job, decision, reason),
    createdAt: '2026-11-27T10:00:00.000Z',
  };
}

function createMemoryStorage() {
  const map = new Map();
  return {
    get length() {
      return map.size;
    },
    key(index) {
      return [...map.keys()][index] ?? null;
    },
    getItem(key) {
      return map.has(key) ? map.get(key) : null;
    },
    setItem(key, value) {
      map.set(key, String(value));
    },
    removeItem(key) {
      map.delete(key);
    },
  };
}

describe('Deterministic preferences & ranking (CI-07 / T-028)', () => {
  it('orders jobs using the declared role and modality before any learned choices', () => {
    const jobs = [
      makeJob({ id: '01-unknown', role: 'Technical Specialist', location: 'Berlin' }),
      makeJob({ id: '02-other-role', role: 'Product Manager', location: 'Remote' }),
      makeJob({ id: '03-role', role: 'Senior Back-End Developer', location: 'On-site' }),
      makeJob({ id: '04-best', role: 'Backend Engineer', location: 'Remote · Brazil' }),
      makeJob({ id: '05-ambiguous', role: 'Technical Specialist', location: 'Remote or Hybrid' }),
      makeJob({ id: '06-negated', role: 'Technical Specialist', location: 'Berlin', jobDescription: 'Not a remote role.' }),
    ];
    const declared = { declaredTargetRole: 'Engenharia de Backend', declaredLocationFilter: 'Remoto no Brasil' };
    const ranked = rankApplications(jobs, [], declared);
    assert.deepEqual(ranked.map(({ application }) => application.id),
      ['04-best', '03-role', '02-other-role', '01-unknown', '05-ambiguous', '06-negated']);
    assert.equal(ranked.every(({ hardExcluded }) => !hardExcluded), true);
    assert.equal(ranked[3].score, ranked[4].score);
    assert.equal(ranked[4].score, ranked[5].score);
    assert.deepEqual(rankApplications(jobs, []).map(({ application }) => application.id), jobs.map(({ id }) => id));
  });

  it('keeps the mode neutral for negated remote work and incompatible named countries', () => {
    const options = { declaredTargetRole: 'Engenharia de Backend', declaredLocationFilter: 'Remoto no Brasil' };
    const jobs = [
      makeJob({ id: '01-remote-unavailable', role: 'Backend Engineer', location: 'Berlin', jobDescription: 'Remote work is not available.' }),
      makeJob({ id: '02-remote-not-full', role: 'Backend Engineer', location: 'Berlin', jobDescription: 'Not a fully remote role.' }),
      makeJob({ id: '03-germany', role: 'Backend Engineer', location: 'Remote · Germany' }),
      makeJob({ id: '04-brazil', role: 'Backend Engineer', location: 'Remote · Brazil' }),
      makeJob({ id: '05-conflicting', role: 'Backend Engineer', location: 'Remote · Brazil',
        jobDescription: 'Remote work is not available.' }),
    ];
    const ranked = rankApplications(jobs, [], options);
    assert.deepEqual(ranked.map(({ application, delta, hardExcluded }) => [application.id, delta, hardExcluded]), [
      ['04-brazil', 17, false],
      ['01-remote-unavailable', 12, false],
      ['02-remote-not-full', 12, false],
      ['03-germany', 12, false],
      ['05-conflicting', 12, false],
    ]);
  });

  it('ranks >= 20 synthetic signals deterministically, hard-cuts below salary floor and reduces off-profile jobs at top', () => {
    const signals = [];
    for (let i = 1; i <= 12; i += 1) {
      const acceptedJob = makeJob({
        id: `hist-acc-${i}`,
        role: 'Staff Frontend Engineer',
        location: 'Remoto · Europa',
        jobDescription: 'React, TypeScript, Tailwind CSS, Node.js. Salário R$ 22.000.',
      });
      signals.push(makeSignal(`sig-acc-${i}`, acceptedJob, 'accept'));
    }
    for (let i = 1; i <= 12; i += 1) {
      const rejectedJob = makeJob({
        id: `hist-rej-${i}`,
        role: 'Desenvolvedor Júnior PHP',
        location: 'Presencial · São Paulo',
        jobDescription: 'PHP, Java, trabalho presencial em escritório. Salário R$ 7.000.',
      });
      const reason = i % 3 === 0 ? 'modality' : i % 3 === 1 ? 'stack' : 'seniority';
      signals.push(makeSignal(`sig-rej-${i}`, rejectedJob, 'reject', reason));
    }
    assert.ok(signals.length >= 20);

    const queue = [
      makeJob({
        id: 'q-low-salary',
        role: 'Staff Frontend Engineer',
        location: 'Remoto',
        jobDescription: 'React, TypeScript, Tailwind CSS. Remuneração R$ 11.000 - R$ 13.000/mês.',
        updatedAt: '2026-11-27T12:00:00.000Z',
      }),
      makeJob({
        id: 'q-off-1',
        role: 'Desenvolvedor Júnior PHP',
        location: 'Presencial · SP',
        jobDescription: 'PHP e Java presencial. Salário R$ 19.000.',
        updatedAt: '2026-11-27T11:50:00.000Z',
      }),
      makeJob({
        id: 'q-off-2',
        role: 'Desenvolvedor Júnior Java',
        location: 'Presencial · RJ',
        jobDescription: 'Java e PHP presencial. Salário R$ 18.500.',
        updatedAt: '2026-11-27T11:40:00.000Z',
      }),
      makeJob({
        id: 'q-fit-1',
        role: 'Staff Frontend Engineer',
        location: 'Remoto · EU',
        jobDescription: 'React, TypeScript, Tailwind CSS, Node.js. Salário R$ 24.000.',
        updatedAt: '2026-11-27T10:00:00.000Z',
      }),
      makeJob({
        id: 'q-fit-2',
        role: 'Staff Frontend Engineer',
        location: 'Remoto · Global',
        jobDescription: 'React, TypeScript e Tailwind CSS. Salário R$ 20.000.',
        updatedAt: '2026-11-27T09:00:00.000Z',
      }),
    ];

    const floor = parseDeclaredSalaryFloor('R$ 18.000 - R$ 25.000/mês');
    assert.equal(floor.amount, 18000);
    assert.equal(floor.currency, 'BRL');

    const run1 = rankApplications(queue, signals, {
      declaredSalaryFloor: floor.amount,
      declaredSalaryCurrency: floor.currency,
      declaredSalaryPeriod: floor.period,
    });
    const run2 = rankApplications(queue, signals, {
      declaredSalaryFloor: floor.amount,
      declaredSalaryCurrency: floor.currency,
      declaredSalaryPeriod: floor.period,
    });

    assert.deepEqual(
      run1.map((item) => [item.application.id, item.score, item.hardExcluded]),
      run2.map((item) => [item.application.id, item.score, item.hardExcluded]),
    );

    // Top 2 must be the on-profile jobs (0% off-profile at top vs 100% before ranking)
    assert.deepEqual(
      run1.slice(0, 2).map((item) => item.application.id),
      ['q-fit-1', 'q-fit-2'],
    );

    // Job below declared salary floor must be hard-excluded at the very bottom
    const last = run1.at(-1);
    assert.equal(last.application.id, 'q-low-salary');
    assert.equal(last.hardExcluded, true);
    assert.equal(last.score, 0);
  });

  it('only applies the salary cut to matching currencies and explicit matching periods', () => {
    const floor = parseDeclaredSalaryFloor('€60.000/ano');
    assert.deepEqual(floor, { amount: 60000, currency: 'EUR', period: 'year' });
    const salaries = {
      monthly: 'Salário €6.000/mês.',
      yearly: 'Remuneração €55.000 per year.',
      unknown: 'Salary €45,000.',
      foreign: 'Salary USD 40,000 per year.',
      competing: 'Compensation €40,000 annually or €4,000 monthly.',
      mixedCurrency: 'Compensation €40,000 to £50,000 per year.',
      ambiguousCurrency: 'Compensation $40,000 per year.',
    };
    const ranked = rankApplications(Object.entries(salaries).map(([id, jobDescription]) =>
      makeJob({ id, jobDescription })), [], {
      declaredSalaryFloor: floor.amount,
      declaredSalaryCurrency: floor.currency,
      declaredSalaryPeriod: floor.period,
    });
    assert.deepEqual(ranked.filter((entry) => entry.hardExcluded).map((entry) => entry.application.id), ['yearly']);
    assert.deepEqual(parseDeclaredSalaryFloor('A combinar'), { amount: null, currency: null, period: null });
    assert.equal(parseDeclaredSalaryFloor('R$ 6.000').period, null);
  });

  it('applies only gradual penalty on 1-2 non-explicit rejections (anti-overfitting)', () => {
    const job = makeJob({
      id: 'job-hybrid-vue',
      role: 'Senior Frontend Engineer',
      location: 'Híbrido · Lisboa',
      jobDescription: 'Vue e TypeScript em modelo híbrido.',
    });

    const oneReject = [makeSignal('s1', job, 'reject', 'modality')];
    const twoRejects = [
      makeSignal('s1', job, 'reject', 'modality'),
      makeSignal('s2', job, 'reject', 'modality'),
    ];

    const [rankedOne] = rankApplications([job], oneReject);
    const [rankedTwo] = rankApplications([job], twoRejects);

    assert.equal(rankedOne.hardExcluded, false);
    assert.equal(rankedTwo.hardExcluded, false);
    assert.ok(rankedOne.score < 50 && rankedOne.score >= 35, `Expected gradual penalty, got ${rankedOne.score}`);
    assert.ok(rankedTwo.score < rankedOne.score && rankedTwo.score >= 25, `Expected steeper gradual penalty, got ${rankedTwo.score}`);

    const weights = summarizePreferences(twoRejects);
    const hybridWeight = weights.find((item) => item.dimension === 'modality' && item.value === 'hibrido');
    assert.ok(hybridWeight && hybridWeight.weight < 0 && hybridWeight.weight >= -18);
  });

  it('persists, undoes, resets and wipes preference signals on Demo reset (SEG-03)', async () => {
    const storage = createMemoryStorage();
    storage.setItem('personal_sentinel_v1', 'KEEP');
    const adapter = new DemoStorageAdapter({ storage });
    const [seedJob] = await adapter.listApplications();

    const saved = await adapter.recordPreferenceSignal(buildPreferenceSignalInput(seedJob, 'reject', 'stack'));
    assert.equal('email' in saved, false);
    assert.equal('phone' in saved, false);

    // Reload persistence
    const reloaded = new DemoStorageAdapter({ storage });
    assert.equal((await reloaded.listPreferenceSignals()).length, 1);

    // Undo single signal
    await reloaded.removePreferenceSignal(saved.id);
    assert.equal((await reloaded.listPreferenceSignals()).length, 0);

    // Record again and verify Demo reset clears preference signals and preserves sentinel
    await reloaded.recordPreferenceSignal(buildPreferenceSignalInput(seedJob, 'accept'));
    assert.equal((await reloaded.listPreferenceSignals()).length, 1);
    await reloaded.resetDemo();
    assert.equal((await reloaded.listPreferenceSignals()).length, 0);
    assert.equal(storage.getItem('personal_sentinel_v1'), 'KEEP');
  });

  it('persists PreferenceSignal in SQLite and erases all records on SEG-02 integral erasure after restart', () => {
    const dataDir = mkdtempSync(path.join(os.tmpdir(), 'ci-pref-sqlite-'));
    try {
      const repo = new SqliteStorageRepository({ dataDir });
      const job = repo.createApplication({
        company: 'Synthetic Labs',
        role: 'Senior Frontend Engineer',
        jobDescription: 'React and TypeScript. Salário R$ 20.000.',
        location: 'Remoto',
      });
      const s1 = repo.preferences.add(buildPreferenceSignalInput(job, 'accept'));
      const s2 = repo.preferences.add(buildPreferenceSignalInput(job, 'reject', 'modality'));
      assert.equal(repo.preferences.list().length, 2);

      // Undo one signal
      repo.preferences.remove(s1.id);
      assert.equal(repo.preferences.list().length, 1);
      assert.equal(repo.preferences.list()[0].id, s2.id);

      // Integral erasure (SEG-02)
      repo.profiles.change({ type: 'erase' }, () => repo.eraseProfileReferences());
      assert.equal(repo.preferences.list().length, 0);
      repo.close();

      // Reopen DB to prove erasure survives restart
      const reopened = new SqliteStorageRepository({ dataDir });
      try {
        assert.equal(reopened.preferences.list().length, 0);
      } finally {
        reopened.close();
      }
    } finally {
      rmSync(dataDir, { recursive: true, force: true });
    }
  });

  it('extracts deterministic job features without storing PII', () => {
    const features = extractJobFeatures(
      makeJob({
        role: 'Staff Frontend Engineer',
        location: 'Remoto · EU',
        jobDescription: 'React, TypeScript, SQL. Compensation EUR 75,000 - EUR 90,000.',
      }),
    );
    assert.deepEqual(features.stacks, ['typescript', 'react', 'sql']);
    assert.equal(features.modality, 'remoto');
    assert.equal(features.seniority, 'staff_principal');
    assert.equal(features.salaryMin, 75000);
    assert.equal(features.salaryMax, 90000);
    assert.equal(features.salaryCurrency, 'EUR');
  });

  it('requires explicit confirmation before resetting persisted preference signals (WCAG 3.3.4)', async () => {
    const storage = createMemoryStorage();
    const adapter = new DemoStorageAdapter({ storage });
    const [seedJob] = await adapter.listApplications();
    await adapter.recordPreferenceSignal(buildPreferenceSignalInput(seedJob, 'accept'));
    await adapter.recordPreferenceSignal(buildPreferenceSignalInput(seedJob, 'reject', 'stack'));
    assert.equal((await adapter.listPreferenceSignals()).length, 2);

    await adapter.resetPreferenceSignals();
    assert.equal((await adapter.listPreferenceSignals()).length, 0);
    assert.equal((await new DemoStorageAdapter({ storage }).listPreferenceSignals()).length, 0);

    const panelSrc = readFileSync(new URL('../src/components/preferences-panel.tsx', import.meta.url), 'utf8');
    assert.match(panelSrc, /confirmingReset/);
    assert.match(panelSrc, /Confirm reset/);
    assert.match(panelSrc, />\s*Cancel\s*</);
    assert.match(panelSrc, /onEscapeKeyDown/);
    assert.doesNotMatch(panelSrc, /onClick=\{\(\) => void onResetAll\(\)\}[\s\S]*Reset preferences/);
  });
});
