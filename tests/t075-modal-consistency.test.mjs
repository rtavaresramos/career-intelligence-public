import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { register } from 'node:module';
import { describe, it } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

register(new URL('./tsx-loader.mjs', import.meta.url));

const FILES = {
  job: '../src/components/job-modal.tsx',
  preferences: '../src/components/preferences-panel.tsx',
  jobFit: '../src/components/job-fit-prototype.tsx',
  interviewPrep: '../src/components/interview-prep-prototype.tsx',
  roleSuggestions: '../src/components/role-suggestions-prototype.tsx',
  test: './t075-modal-consistency.test.mjs',
};

const PROTOTYPES = {
  jobFit: {
    title: 'Explain fit',
    trigger: 'Explain fit · ${fixture.role}',
    review: 'Review minimum excerpt',
    exportName: 'JobFitPrototype',
  },
  interviewPrep: {
    title: 'Prepare interview',
    trigger: 'Prepare interview · ${fixture.role}',
    review: 'Review minimum selection',
    exportName: 'InterviewPrepPrototype',
  },
  roleSuggestions: {
    title: 'Suggest roles',
    trigger: 'Suggest roles · ${fixture.label}',
    review: 'Review minimum excerpt',
    exportName: 'RoleSuggestionsPrototype',
  },
};

function source(key) {
  return readFileSync(new URL(FILES[key], import.meta.url), 'utf8');
}

function uiImports(code) {
  return code.match(/import \{[\s\S]*?\} from '@personal-platform\/ui';/)?.[0] ?? '';
}

function collect(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const url = new URL(`${entry.name}${entry.isDirectory() ? '/' : ''}`, directory);
    return entry.isDirectory() ? collect(url) : [url];
  });
}

const { JobModal } = await import('../src/components/job-modal.tsx');
const { PreferencesPanel } = await import('../src/components/preferences-panel.tsx');
const { default: JobFitPrototype } = await import('../src/components/job-fit-prototype.tsx');
const { default: InterviewPrepPrototype } = await import('../src/components/interview-prep-prototype.tsx');
const { default: RoleSuggestionsPrototype } = await import('../src/components/role-suggestions-prototype.tsx');

describe('T-075 sobreposições consistentes', () => {
  it('remove SidePanel e Sheet de todo src/', () => {
    const offenders = collect(new URL('../src/', import.meta.url)).filter((url) =>
      /SidePanel|Sheet/.test(readFileSync(url, 'utf8')),
    );

    assert.deepEqual(offenders.map((url) => url.pathname.split('/src/')[1]), []);
  });

  it('importa e usa Modal nos cinco componentes sem prop side', () => {
    for (const key of Object.keys(FILES).filter((key) => key !== 'test')) {
      const code = source(key);
      const imports = uiImports(code);

      assert.match(imports, /\bModal,/, key);
      assert.match(imports, /\bModalContent,/, key);
      assert.match(code, /<Modal\b/, key);
      assert.doesNotMatch(code, /\bside="/, key);
      assert.doesNotMatch(code, /SidePanel|Sheet/, key);
    }

    for (const key of ['job', 'preferences']) {
      const imports = uiImports(source(key));
      for (const name of ['ModalHeader', 'ModalBody', 'ModalFooter', 'ModalTitle', 'ModalDescription']) {
        assert.match(imports, new RegExp(`\\b${name},`), `${key}: ${name}`);
      }
    }

    for (const key of Object.keys(PROTOTYPES)) {
      const imports = uiImports(source(key));
      for (const name of ['ModalHeader', 'ModalBody', 'ModalFooter', 'ModalTitle', 'ModalDescription', 'ModalTrigger']) {
        assert.match(imports, new RegExp(`\\b${name},`), `${key}: ${name}`);
      }
      assert.match(source(key), /<ModalTrigger asChild>/, key);
      assert.match(source(key), /onOpenAutoFocus=\{\(event\) => \{/, key);
    }
  });

  it('unifica capture, create e edit em um único ModalContent', () => {
    const job = source('job');

    assert.doesNotMatch(job, /const (Overlay|Content|Header|Title|Description|Body|Footer)\s*=/);
    assert.doesNotMatch(job, /capture \? (SidePanel|Modal|Overlay|Content|Header|Title|Description|Body|Footer)/);
    assert.match(job, /<Modal open=\{open\} onOpenChange=/);
    assert.equal((job.match(/<ModalContent\b/g) ?? []).length, 1);
    assert.match(job, /<ModalContent\s+className="max-w-2xl"/);
    assert.match(job, /<ModalHeader>/);
    assert.match(job, /<ModalBody className="flex flex-col gap-4">/);
    assert.match(job, /<ModalFooter>/);
  });

  it('preserva títulos, descrições, validação e ações do JobModal', () => {
    const job = source('job');

    assert.match(job, /<ModalTitle>\{capture \? 'Add a job from a listing' : mode === 'edit' \? 'Edit job' : 'Add a job'\}<\/ModalTitle>/);
    assert.match(job, /Paste the link and description\. The job will be saved in To review\./);
    assert.match(job, /Enter the company, role, and job description to track this application\./);
    assert.match(job, /validateCreateJobInput\(draft, mode === 'edit'\)/);
    assert.match(job, /assistedCapture: capture \|\| undefined/);
    assert.match(job, /required=\{capture\}/);
    assert.match(job, /hideCloseButton=\{capture && submitting\}/);
    assert.match(job, /onCloseAutoFocus=\{event => \{/);
    assert.match(job, /returnFocusTo\.focus\(\)/);
    assert.match(job, /onOpenChange=\{next => \{ if \(!submitting\) onOpenChange\(next\); \}\}/);
    assert.match(job, />\s*Cancel\s*</);
    assert.match(job, /optimisticStatus=\{submitting \? 'pending' : 'idle'\}/);
    assert.match(job, /\{mode === 'edit' \? 'Save changes' : 'Save job'\}/);
  });

  it('preserves controls, counts, and focus in Learned preferences', () => {
    const preferences = source('preferences');

    assert.match(preferences, /<ModalContent\s+aria-label="Learned preferences"/);
    assert.match(preferences, /<ModalTitle>Learned preferences<\/ModalTitle>/);
    assert.match(preferences, /See how choices in To review affect job ranking\./);
    assert.match(preferences, /Salary preferences/);
    assert.match(preferences, /Active ranking adjustments/);
    assert.match(preferences, /Choice history \(\{signals\.length\}\)/);
    assert.match(preferences, /Undo choice for \$\{signal\.role\}/);
    assert.match(preferences, /confirmingReset/);
    assert.match(preferences, /Confirm reset/);
    assert.match(preferences, /Reset preferences/);
    assert.match(preferences, /onEscapeKeyDown=\{\(event\) => \{/);
    assert.match(preferences, /onCloseAutoFocus=\{\(event\) => \{/);
    assert.match(preferences, /trigger\.focus\(\)/);
    assert.match(preferences, /<ModalBody className="flex flex-col gap-6">/);
    assert.doesNotMatch(preferences, /sticky top-0|bg-surface-elevated|backdrop-blur-sm/);
    assert.match(preferences, /border-t border-hairline pt-3/);
    assert.match(preferences, /sm:justify-between/);
  });

  it('troca apenas a sobreposição nos três protótipos', () => {
    for (const [key, expected] of Object.entries(PROTOTYPES)) {
      const code = source(key);

      assert.ok(code.includes(`<ModalTitle>${expected.title}</ModalTitle>`), key);
      assert.ok(code.includes(`aria-label={\`${expected.trigger}\`}`), key);
      assert.ok(code.includes(`export default function ${expected.exportName}()`), key);
      assert.match(code, /Local simulation with synthetic data/, key);
      assert.ok(code.includes(expected.review), key);
      assert.match(code, /<ModalBody className="flex flex-col gap-4">/, key);
      assert.match(code, /<ModalFooter className="flex flex-wrap gap-2">/, key);
    }

    for (const key of ['jobFit', 'interviewPrep']) {
      assert.match(source(key), /View local result/, key);
      assert.match(source(key), /Review excerpts/, key);
    }

    const roleCode = source('roleSuggestions');
    assert.match(roleCode, /<RoleSuggestionFooterActions/);
    assert.match(roleCode, /onShowLocal=\{\(\) => setStage\('local'\)\}/);
    assert.match(roleCode, /onReturnToReview=\{\(\) => resetToReview\(null\)\}/);
  });

  it('monta os cinco componentes com a sobreposição fechada', () => {
    const closedJob = renderToStaticMarkup(React.createElement(JobModal, {
      open: false,
      mode: 'capture',
      onOpenChange: () => {},
      onSubmit: async () => {},
    }));
    assert.doesNotMatch(closedJob, /Add a job from a listing|role="dialog"/);

    const closedPreferences = renderToStaticMarkup(React.createElement(PreferencesPanel, {
      open: false,
      signals: [],
      declaredSalary: { amount: null, currency: null, period: null },
      busy: false,
      statusMessage: null,
      onOpenChange: () => {},
      triggerRef: { current: null },
      onUndoSignal: async () => {},
      onResetAll: async () => {},
    }));
    assert.doesNotMatch(closedPreferences, /Learned preferences|role="dialog"/);

    const prototypes = [
      [JobFitPrototype, 'Explain fit'],
      [InterviewPrepPrototype, 'Prepare interview'],
      [RoleSuggestionsPrototype, 'Suggest roles'],
    ];
    for (const [Component, label] of prototypes) {
      const markup = renderToStaticMarkup(React.createElement(Component));
      assert.match(markup, new RegExp(label), label);
      assert.doesNotMatch(markup, /role="dialog"/, label);
    }
  });

  it('mantém os seis arquivos dentro do limite de 350 linhas', () => {
    for (const key of Object.keys(FILES)) {
      const lines = source(key).trimEnd().split('\n').length;
      assert.ok(lines <= 350, `${key} tem ${lines} linhas`);
    }
  });
});
