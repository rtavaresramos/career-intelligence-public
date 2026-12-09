import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const source = readFileSync(
  new URL('../src/components/job-preparation.tsx', import.meta.url), 'utf8',
);
const previewSource = readFileSync(
  new URL('../src/components/curriculum-preview.tsx', import.meta.url), 'utf8',
);

test('the generated curriculum is previewed from the same prepared document that is downloaded', () => {
  assert.ok(source.includes("import { CurriculumPreview } from './curriculum-preview.tsx'"));
  assert.ok(source.includes('<CurriculumPreview'));
  assert.ok(source.includes('draft.documents.cv'));
  assert.ok(source.includes('View resume preview'));
  assert.ok(source.includes("Download {document.title.toLocaleLowerCase('en')} as"));
});

test('the scrollable preview surface has its own accessible name', () => {
  assert.ok(previewSource.includes('<ModalBody'));
  assert.ok(previewSource.includes('role="region"'));
  assert.ok(previewSource.includes('`Resume preview reading area for ${document.title}`'));
  assert.ok(previewSource.includes('`Cover letter preview reading area for ${document.title}`'));
  assert.ok(previewSource.includes('tabIndex={0}'));
});
