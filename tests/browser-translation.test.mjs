import assert from 'node:assert/strict';
import { test } from 'node:test';
import { supportsJobTranslation, translateJobDescription } from '../src/domain/browser-translation.ts';

const description = 'Wir suchen eine Produktmanagerin für unser Team in Berlin.\nIhre Aufgaben umfassen die Produktentwicklung.';
const translated = 'We are looking for a product manager for our team in Berlin.\nYour responsibilities include product development.';

function fixture(t, { language = 'de', confidence = 0.98, availability = 'available', active = true } = {}) {
  const { signal } = new AbortController();
  const detector = { detect: t.mock.fn(async () => [{ detectedLanguage: language, confidence }]) };
  const translator = { translate: t.mock.fn(async () => translated) };
  const host = {
    LanguageDetector: { availability: async () => 'available', create: t.mock.fn(async () => detector) },
    Translator: {
      availability: t.mock.fn(async () => availability),
      create: t.mock.fn(async () => translator),
    },
    navigator: { userActivation: { isActive: active } },
  };
  return { host, signal, detector, translator };
}

test('detects locally and translates the full text with the English language pair', async (t) => {
  const { host, signal, detector, translator } = fixture(t);
  assert.equal(supportsJobTranslation(host), true);
  const progress = [];
  const result = await translateJobDescription(description, signal, (phase) => progress.push(phase), host);
  assert.deepEqual(result, { kind: 'translated', text: translated, sourceLanguage: 'de' });
  assert.deepEqual(detector.detect.mock.calls[0].arguments, [description, { signal }]);
  assert.deepEqual(host.Translator.availability.mock.calls[0].arguments, [{ sourceLanguage: 'de', targetLanguage: 'en' }]);
  assert.deepEqual(host.Translator.create.mock.calls[0].arguments, [{ sourceLanguage: 'de', targetLanguage: 'en', signal }]);
  assert.deepEqual(translator.translate.mock.calls[0].arguments, [description, { signal }]);
  assert.equal(progress.at(-1), 'translating');
});

test('keeps the original for English or inconclusive detector results', async (t) => {
  for (const [options, kind] of [
    [{ language: 'en-GB' }, 'already-english'],
    [{ language: 'und' }, 'unknown-language'],
    [{ confidence: 0.45 }, 'unknown-language'],
  ]) {
    const { host, signal } = fixture(t, options);
    const result = await translateJobDescription(description, signal, () => {}, host);
    assert.equal(result.kind, kind);
    assert.equal(host.Translator.availability.mock.callCount(), 0);
  }
});

test('turns a required download into a follow-up gesture without detecting twice', async (t) => {
  const { host, signal } = fixture(t, { availability: 'downloadable', active: false });
  assert.deepEqual(await translateJobDescription(description, signal, () => {}, host), {
    kind: 'activation-required',
    sourceLanguage: 'de',
  });
  assert.equal(host.Translator.create.mock.callCount(), 0);
  host.navigator.userActivation.isActive = true;
  assert.equal((await translateJobDescription(description, signal, () => {}, host, 'de')).kind, 'translated');
  assert.equal(host.LanguageDetector.create.mock.callCount(), 1);
});

test('reports unavailable APIs or unsupported language pairs without attempting translation', async (t) => {
  const { host, signal } = fixture(t, { availability: 'unavailable' });
  assert.equal(supportsJobTranslation({}), false);
  assert.deepEqual(await translateJobDescription(description, signal, () => {}, {}), { kind: 'unavailable' });
  assert.deepEqual(await translateJobDescription(description, signal, () => {}, host), { kind: 'unavailable' });
  assert.equal(host.Translator.create.mock.callCount(), 0);
});
