import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { DemoProfileRepository } from '../src/adapters/demo-profile.ts';
import { SqliteStorageRepository } from '../server/db.mjs';
import { applyProfileChange, emptyProfileState, prefillProfile, suggestTargetRoles } from '../src/domain/profile.ts';

test('profile, evidence and immutable document versions survive reload; erasure retries clean the database and files', () => {
  const dataDir = mkdtempSync(path.join(os.tmpdir(), 'ci-profile-test-'));
  const marker = 'SYNTHETIC-SEG02-DEL';
  let repository;
  const change = (action) => repository.profiles.change(action, () => repository.eraseProfileReferences());
  try {
    let failCleanup = true;
    repository = new SqliteStorageRepository({
      dataDir,
      removeProfileFiles(file, options) {
        if (failCleanup) throw new Error('Simulated cleanup failure');
        rmSync(file, options);
      },
    });
    const profile = { ...emptyProfileState().profile, targetRole: 'Engenharia', experience: marker };
    const original = change({ type: 'save', profile, baseCv: marker, evidence: marker });
    assert.equal(original.documents[0].version, 1);
    assert.ok(original.evidence[0].id);
    const versioned = change({ type: 'document', kind: 'cv', title: 'Currículo alternativo', text: marker });
    assert.equal(versioned.documents[0].version, 2);
    assert.equal(versioned.activeDocuments.cv, original.documents[0].id);
    change({ type: 'activate', id: versioned.documents[0].id });
    const description = 'Procuramos experiência em TypeScript, React e desenvolvimento de interfaces acessíveis e testadas.';
    const job = repository.createApplication({ company: 'Empresa sintética', role: 'Frontend', jobDescription: description });
    const snapshot = repository.evaluations.add(job.id, {
      jobDescription: description,
      documents: { cv: { versionId: original.documents[0].id } },
    });
    assert.equal(snapshot.documentVersions.cv, original.documents[0].id);

    repository.close();
    repository = new SqliteStorageRepository({
      dataDir,
      removeProfileFiles(file, options) {
        if (failCleanup) throw new Error('Simulated cleanup failure');
        rmSync(file, options);
      },
    });
    const restored = repository.profiles.read();
    assert.equal(restored.profile.experience, marker);
    assert.equal(restored.evidence[0].id, original.evidence[0].id);
    assert.equal(restored.activeDocuments.cv, versioned.documents[0].id);
    assert.equal(restored.documents[1].id, original.documents[0].id);

    for (const directory of ['profile-cache', 'profile-temp']) {
      mkdirSync(path.join(dataDir, directory));
      writeFileSync(path.join(dataDir, directory, 'derived.txt'), marker);
    }
    assert.equal(change({ type: 'erase' }).cleanupPending, true);
    assert.deepEqual(repository.profiles.read().documents, []);
    assert.deepEqual(repository.evaluations.list(job.id), []);
    assert.ok(repository.getApplication(job.id));
    assert.throws(() => change({ type: 'save', profile }), { status: 409 });

    repository.close();
    failCleanup = false;
    repository = new SqliteStorageRepository({ dataDir });
    assert.equal(repository.profiles.read().cleanupPending, true);
    assert.deepEqual(change({ type: 'erase' }), emptyProfileState());
    assert.equal(existsSync(path.join(dataDir, 'profile-temp')), false);
    assert.equal(existsSync(path.join(dataDir, 'profile-cache')), false);
    for (const file of readdirSync(dataDir)) {
      assert.equal(readFileSync(path.join(dataDir, file)).includes(marker), false, file);
    }

    repository.close();
    repository = new SqliteStorageRepository({ dataDir });
    assert.deepEqual(repository.profiles.read(), emptyProfileState());
  } finally {
    repository?.close();
    rmSync(dataDir, { recursive: true, force: true });
  }
});


test('guided and pasted profiles preserve edits and require evidence before activating a draft', () => {
  const empty = emptyProfileState();
  const profile = prefillProfile(
    'Experiência profissional\nCriação de uma interface em React\nHabilidades\nReact e CSS',
    { ...empty.profile, skills: 'CSS mantido pelo usuário' },
  );
  assert.equal(profile.experience, 'Criação de uma interface em React');
  assert.equal(profile.skills, 'CSS mantido pelo usuário');
  assert.equal(suggestTargetRoles(profile)[0], 'Engenharia de Frontend');
  const draft = applyProfileChange(empty, { type: 'save', profile });
  assert.equal(draft.documents[0].origin, 'profile');
  assert.equal(draft.activeDocuments.cv, null);
  assert.throws(() => applyProfileChange(draft, { type: 'activate', id: draft.documents[0].id }), { status: 409 });
  const active = applyProfileChange(draft, { type: 'save', profile, evidence: 'Melhoria de navegação com React' });
  assert.equal(active.activeDocuments.cv, active.documents[0].id);
  assert.equal(active.documents[1].id, draft.documents[0].id);
  assert.match(active.documents[0].text, /Melhoria de navegação com React/);

  const pasted = applyProfileChange(empty, { type: 'save', profile, baseCv: 'Currículo sintético' });
  assert.equal(pasted.activeDocuments.cv, null);
  const pastedActive = applyProfileChange(pasted, { type: 'save', profile, evidence: 'Entrega sintética' });
  assert.equal(pastedActive.activeDocuments.cv, pasted.documents[0].id);
});


test('a CV suggests its explicit role before tool-based roles and leaves the target editable', () => {
  const existing = { ...emptyProfileState().profile, targetRole: 'Direção de Produto' };
  const cv = [
    'Berufserfahrung',
    'Product Manager',
    'Ausbildung',
    'Mestrado em Gestão',
    'Kenntnisse',
    'SQL e Python',
    'Sprachen',
    'Alemão e português',
  ].join('\n');
  const profile = prefillProfile(cv, existing);

  assert.equal(suggestTargetRoles(profile, cv)[0], 'Product Management');
  assert.deepEqual(suggestTargetRoles(profile, 'Sem histórico profissional'), []);
  assert.equal(profile.targetRole, existing.targetRole);
  assert.equal(profile.experience, 'Product Manager');
  assert.equal(profile.education, 'Mestrado em Gestão');
  assert.equal(profile.skills, 'SQL e Python');
  assert.equal(profile.languages, 'Alemão e português');
});


test('demo profile and pasted documents stay in memory and can be cleared', async () => {
  let clears = 0;
  const demo = new DemoProfileRepository(() => { clears++; });
  await demo.change({ type: 'document', kind: 'letter', title: 'Carta', text: 'Carta de exemplo' });
  assert.equal((await demo.read()).documents.length, 1);
  assert.deepEqual(await new DemoProfileRepository().read(), emptyProfileState());
  assert.deepEqual(await demo.change({ type: 'erase' }), emptyProfileState());
  assert.equal(clears, 1);
});


test('numbered and bulleted achievements become individual records without splitting prose', () => {
  const state = emptyProfileState();
  const saved = applyProfileChange(state, {
    type: 'save',
    profile: state.profile,
    evidence: '1. Reduzi o tempo de revisão.\r\nDetalhei o resultado na retrospectiva.\r\n2) Documentei o fluxo.\r\n• Treinei o time.',
  });

  assert.deepEqual(saved.evidence.map(item => item.text), [
    'Reduzi o tempo de revisão.\nDetalhei o resultado na retrospectiva.',
    'Documentei o fluxo.',
    'Treinei o time.',
  ]);
  assert.equal(new Set(saved.evidence.map(item => item.id)).size, 3);

  const prose = 'Reduzi o retrabalho.\nUsei 2.5 dias como referência.';
  const added = applyProfileChange(saved, { type: 'addEvidence', text: prose });
  assert.equal(added.evidence.length, 4);
  assert.equal(added.evidence.at(-1).text, prose);
  const inline = applyProfileChange(saved, { type: 'addEvidence', text: '1. Revisei o fluxo 2. Medi o resultado 3. Apresentei ao time' });
  assert.deepEqual(inline.evidence.slice(-3).map(item => item.text), ['Revisei o fluxo', 'Medi o resultado', 'Apresentei ao time']);
  assert.throws(() => applyProfileChange(added, { type: 'addEvidence', text: ' ' }), { status: 400 });
  assert.throws(() => applyProfileChange({
    ...added, evidence: Array.from({ length: 99 }, (_, id) => ({ id: String(id), text: prose })),
  }, { type: 'addEvidence', text: '- Uma entrega\n- Outra entrega' }), { status: 400 });
});


test('legacy pasted lists keep stable item IDs and support saving edits and deleting one item', () => {
  const dataDir = mkdtempSync(path.join(os.tmpdir(), 'ci-legacy-profile-test-'));
  let repository = new SqliteStorageRepository({ dataDir });
  try {
    const initial = repository.profiles.change({
      type: 'save',
      profile: emptyProfileState().profile,
      baseCv: 'Currículo sintético',
      evidence: 'Entrega inicial',
    });
    const id = initial.evidence[0].id;
    const legacy = {
      ...initial,
      evidence: [{ id, text: '1. Melhorei o carregamento\n2. Documentei a integração\n3. Revisei a acessibilidade' }],
    };
    repository.db.prepare('UPDATE profile_state SET state = ? WHERE id = 1').run(JSON.stringify(legacy));

    const items = repository.profiles.read().evidence;
    assert.equal(items.length, 3);
    assert.equal(items[0].id, id);
    assert.deepEqual(repository.profiles.read().evidence, items);

    const updatedText = 'Documentei a integração\n- Guia\n- Código de exemplo';
    const updated = repository.profiles.change({ type: 'updateEvidence', id: items[1].id, text: updatedText });
    assert.equal(updated.evidence[1].text, updatedText);
    const removed = repository.profiles.change({ type: 'removeEvidence', id: items[0].id });
    assert.deepEqual(removed.evidence.map(item => item.id), [items[1].id, items[2].id]);
    assert.deepEqual(removed.documents, initial.documents);
    assert.throws(() => repository.profiles.change({ type: 'removeEvidence', id }), { status: 404 });

    repository.close();
    repository = new SqliteStorageRepository({ dataDir });
    assert.deepEqual(repository.profiles.read().evidence, removed.evidence);
    repository.profiles.change({ type: 'removeEvidence', id: items[1].id });
    const empty = repository.profiles.change({ type: 'removeEvidence', id: items[2].id });
    assert.equal(empty.activeDocuments.cv, null);
    assert.deepEqual(empty.documents, initial.documents);
    assert.throws(() => repository.profiles.change({ type: 'activate', id: initial.documents[0].id }), { status: 409 });
  } finally {
    repository.close();
    rmSync(dataDir, { recursive: true, force: true });
  }
});
