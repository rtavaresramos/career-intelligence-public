import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  cvFromLibrary, initialCvSelection, noneSelection, pasted, pdfSelection, selectedValue,
} from '../src/domain/curriculum-selection.ts';
import { emptyProfileState } from '../src/domain/profile.ts';

const cv = {
  id: 'cv-1', kind: 'cv', title: 'Currículo base', text: 'Experiência', version: 1,
  createdAt: '2026-11-29T00:00:00.000Z',
};
const withActiveCv = {
  ...emptyProfileState(),
  documents: [cv],
  activeDocuments: { cv: cv.id, letter: null },
};

test('initial curriculum selection matches the form state before the library loads', () => {
  assert.equal(initialCvSelection(), pasted);
  assert.equal(cvFromLibrary(withActiveCv, false), cv.id);
  const withoutActive = { ...withActiveCv, activeDocuments: { cv: null, letter: null } };
  assert.equal(cvFromLibrary(withoutActive, false), undefined);
  assert.equal(cvFromLibrary({ ...withActiveCv, cleanupPending: true }, false), undefined);
});

test('an explicit curriculum choice is preserved when the library resolves', () => {
  assert.equal(cvFromLibrary(withActiveCv, true), undefined);
});

test('a synthetic empty Select change does not become “Não incluir”', () => {
  assert.equal(selectedValue(''), undefined);
  assert.equal(selectedValue(noneSelection), '');
  assert.equal(selectedValue(pasted), pasted);
  assert.equal(selectedValue(pdfSelection), pdfSelection);
  assert.equal(selectedValue(cv.id), cv.id);
});
