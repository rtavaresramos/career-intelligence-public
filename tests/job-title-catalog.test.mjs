import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findJobTitles } from '../src/domain/job-title-catalog.ts';

const titles = query => findJobTitles(query).flatMap(group => group.titles);

test('catalog includes distinct roles across technology, product and marketing', () => {
  const all = titles('');
  assert.equal(new Set(all).size, all.length);
  assert.ok(all.length > 60);
  for (const expected of ['AI Product Engineer', 'Platform Engineer', 'Product Owner', 'UX Researcher', 'CRM Specialist', 'Paid Media Specialist']) {
    assert.ok(all.includes(expected), expected);
  }
});

test('search matches localized aliases and leaves unmatched titles available for manual entry', () => {
  for (const [query, expected] of [
    ['engenheiro de dados', 'Data Engineer'],
    ['softwareentwickler', 'Software Engineer'],
    ['frontend entwickler', 'Frontend Engineer'],
    ['gestão de produto', 'Product Manager'],
    ['produktdesigner', 'Product Designer'],
    ['midia paga', 'Paid Media Specialist'],
    ['Suchmaschinenoptimierung', 'SEO Specialist'],
  ]) assert.ok(titles(query).includes(expected), query);
  assert.deepEqual(titles('Especialista em foguetes de papel'), []);
});
