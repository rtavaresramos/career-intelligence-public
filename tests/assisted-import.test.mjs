import assert from 'node:assert/strict';
import test from 'node:test';
import { buildAssistedImportPrompt } from '../src/domain/assisted-import.ts';

test('builds a prompt for the selected sources and local workspace', () => {
  const prompt = buildAssistedImportPrompt({
    workspaceUrl: 'http://127.0.0.1:4190/index.html?private=example#/sources',
    enabledSources: ['Greenhouse', 'Lever'],
    criteria: 'Frontend engineer, remote',
    mode: 'personal',
  });
  assert.match(prompt, /Selected sources: Greenhouse, Lever/);
  assert.match(prompt, /Frontend engineer, remote/);
  assert.match(prompt, /index\.html#\/sources/);
  assert.match(prompt, /Check for duplicates/);
  assert.match(prompt, /To review/);
  assert.doesNotMatch(prompt, /private=|fictional listings/);
});

test('keeps demo instructions synthetic and asks for missing criteria', () => {
  const prompt = buildAssistedImportPrompt({
    workspaceUrl: 'http://127.0.0.1:4191/demo.html#/sources',
    enabledSources: ['Lever'],
    criteria: ' ',
    mode: 'demo',
  });
  assert.match(prompt, /fictional listings and example\.com URLs only/);
  assert.match(prompt, /Ask me for my target role/);
  assert.match(prompt, /demo\.html#\/sources/);
});
