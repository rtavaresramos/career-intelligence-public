import assert from 'node:assert/strict';
import { register } from 'node:module';
import { test } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createDeclaredJobPriority } from '../src/domain/declared-job-priorities.ts';
import { applyProfileChange, desiredPositions, emptyProfileState } from '../src/domain/profile.ts';
import { readLegacySalary } from '../src/domain/profile-preferences.ts';

register(new URL('./tsx-loader.mjs', import.meta.url));
const { ProfileSummaryCard } = await import('../src/components/profile-summary-card.tsx');

test('editing the profile summary preserves a legacy position and leaves background and documents intact', () => {
  const previous = applyProfileChange(emptyProfileState(), {
    type: 'save',
    profile: { ...emptyProfileState().profile, targetRole: 'AI Engineer', experience: 'Experiência fictícia' },
    evidence: 'Uma conquista',
    baseCv: 'Currículo fictício',
  });
  assert.deepEqual(desiredPositions(previous.profile), ['AI Engineer']);
  const updated = applyProfileChange(previous, {
    type: 'updateSummary',
    summary: {
      targetRole: 'AI Engineer',
      targetRoles: ['AI Engineer', ' Data Analyst ', 'data analyst', ''],
      salaryRange: '70000 euros',
      locationFilter: 'Berlin, híbrido',
      experience: 'Não faz parte do resumo',
    },
  });
  assert.deepEqual(desiredPositions(updated.profile), ['AI Engineer', 'Data Analyst']);
  assert.equal(updated.profile.targetRole, 'AI Engineer');
  assert.equal(updated.profile.experience, previous.profile.experience);
  assert.equal(updated.documents, previous.documents);
  assert.deepEqual(updated.evidence, previous.evidence);
  assert.equal(readLegacySalary(updated.profile.salaryRange).minimum, '70000');
  assert.equal(readLegacySalary(updated.profile.salaryRange).currency, 'EUR');
});

test('each position independently contributes the same ranking boost', () => {
  const priority = createDeclaredJobPriority(['AI Engineer', 'Data Analyst'], '');
  for (const role of ['AI Engineer', 'Senior Data Analyst', 'AI Engineer / Data Analyst']) {
    assert.equal(priority({ role, jobDescription: '' }), 12);
  }
  assert.equal(priority({ role: 'Data Engineer', jobDescription: '' }), 0);
});

function cardProps(overrides = {}) {
  return {
    positions: ['AI Engineer'],
    salary: '70000 EUR',
    work: 'Berlim, híbrido',
    hasData: true,
    cleanupPending: false,
    onEdit: () => {},
    ...overrides,
  };
}

function collect(node, predicate, found = []) {
  if (Array.isArray(node)) {
    for (const child of node) collect(child, predicate, found);
  } else if (node && typeof node === 'object' && 'props' in node) {
    if (predicate(node)) found.push(node);
    collect(node.props.children, predicate, found);
  }
  return found;
}

function editControl(tree, label) {
  const [control] = collect(tree, (element) => element.props?.['aria-label'] === label);
  return control;
}

function renderedButton(html, label) {
  return html.match(new RegExp(`<button[^>]*aria-label="${label}"[^>]*>[\\s\\S]*?</button>`))?.[0];
}

test('profile summary exposes a single Pencil icon control in the card header', () => {
  const props = cardProps();
  const tree = ProfileSummaryCard(props);
  const control = editControl(tree, 'Edit profile');

  assert.ok(control, 'expected an icon control named Edit profile');
  assert.equal(control.props.title, 'Edit profile');
  assert.equal(control.props.size, 'icon');
  assert.equal(control.props.variant, 'ghost');

  const [header] = collect(tree, (element) => typeof element.props?.className === 'string'
    && element.props.className.includes('justify-between'));
  assert.ok(header, 'expected the card header to reserve the top-right slot');
  assert.match(header.props.className, /items-start/);
  assert.equal(header.props.children.at(-1), control, 'the control must be the last header child');

  const summary = collect(header.props.children[0], (element) => element.props?.children === 'Your profile');
  assert.equal(summary.length, 1, 'title and description stay in a block beside the control');

  const html = renderToStaticMarkup(tree);
  const buttonHtml = renderedButton(html, 'Edit profile');
  assert.ok(buttonHtml);
  assert.equal((html.match(/<button/g) ?? []).length, 1);
  assert.match(buttonHtml, /lucide-pencil/);
  assert.doesNotMatch(buttonHtml, /lucide-paintbrush/);
  assert.equal((buttonHtml.match(/<svg/g) ?? []).length, 1);
  assert.doesNotMatch(buttonHtml, />Edit profile</);
  assert.doesNotMatch(html, />Edit profile<\/button>/);
  assert.doesNotMatch(html, />Create profile<\/button>/);
});

test('clicking the icon control opens the same editor that the text button opened', () => {
  const opened = [];
  const control = editControl(ProfileSummaryCard(cardProps({
    onEdit: () => opened.push('edit-profile'),
  })), 'Edit profile');

  assert.equal(typeof control.props.onClick, 'function');
  control.props.onClick();
  assert.deepEqual(opened, ['edit-profile']);
});

test('empty profile names the icon control Create profile without visible text', () => {
  const opened = [];
  const props = cardProps({
    positions: [],
    salary: '',
    work: '',
    hasData: false,
    onEdit: () => opened.push('profile'),
  });
  const control = editControl(ProfileSummaryCard(props), 'Create profile');

  assert.ok(control);
  assert.equal(control.props.title, 'Create profile');
  control.props.onClick();
  assert.deepEqual(opened, ['profile']);

  const html = renderToStaticMarkup(ProfileSummaryCard(props));
  assert.ok(renderedButton(html, 'Create profile'));
  assert.doesNotMatch(html, />Create profile<\/button>/);
  assert.doesNotMatch(html, />Edit profile<\/button>/);
});

test('pending cleanup disables the icon control but keeps its accessible name', () => {
  const control = editControl(ProfileSummaryCard(cardProps({ cleanupPending: true })), 'Edit profile');

  assert.ok(control);
  assert.equal(control.props.disabled, true);
  assert.equal(control.props.title, 'Edit profile');
});
