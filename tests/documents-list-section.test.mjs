import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const list = readFileSync(new URL('../src/components/documents-list-section.tsx', import.meta.url), 'utf8');
const editor = readFileSync(new URL('../src/components/document-modal.tsx', import.meta.url), 'utf8');

test('document cards identify the contents and the default without a version badge', () => {
  for (const label of ['{item.title}', '{KIND_LABEL[item.kind]}', 'Default', 'formatDate.format(date)', 'item.text.slice(0, 420)']) {
    assert.ok(list.includes(label), label);
  }
  assert.ok(!list.includes('Version {item.version}'));
});

test('the original, formatted preview, and editable application text have distinct actions', () => {
  for (const label of ['Open original PDF', 'Original PDF unavailable', 'Preview formatted resume', 'Edit document', 'onDeleteDocument(item)']) {
    assert.ok(list.includes(label), label);
  }
  assert.ok(editor.includes('Text used for applications'));
  assert.ok(editor.includes('Replace with a PDF'));
  assert.ok(editor.includes("useState(document?.text ?? '')"));
});

test('adding and setting defaults remain available', () => {
  for (const label of ['disabled={disabled}', 'Add a resume or cover letter', 'No saved documents', 'Set as default', 'Add an achievement in Profile']) {
    assert.ok(list.includes(label), label);
  }
});
