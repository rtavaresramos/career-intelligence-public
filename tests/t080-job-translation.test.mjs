import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
import { describe, it } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

register(new URL('./tsx-loader.mjs', import.meta.url));

const {
  byteLength,
  buildTranslationUrl,
  parseTranslationResponse,
  splitForTranslation,
  translateJobDescription,
} = await import('../src/domain/job-translation.ts');
const { JobDetail } = await import('../src/components/job-detail.tsx');

function source(relativePath) {
  return readFileSync(new URL(relativePath, import.meta.url), 'utf8');
}

const job = {
  id: 'demo-job-01',
  company: 'Empresa sintética',
  role: 'Vaga sintética',
  jobDescription: 'Warum diese Stelle? Wir suchen eine Person mit TypeScript und Vue.',
  status: 'Para avaliar',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  statusEvents: [],
};

describe('tradução assistida da vaga via MyMemory', () => {
  it('fatia o texto em blocos dentro do limite de bytes da API', () => {
    const text = Array.from({ length: 12 }, () => 'Warum diese Stelle? Wir suchen eine Person mit TypeScript und Vue.').join('\n\n');
    const chunks = splitForTranslation(text);

    assert.ok(chunks.length > 1);
    assert.ok(chunks.every(chunk => byteLength(chunk.text) <= 450));
    assert.match(chunks.map(chunk => chunk.text).join(' '), /Warum diese Stelle\?/);
    assert.match(chunks.map(chunk => chunk.text).join(' '), /TypeScript und Vue\./);
    assert.ok(chunks.some(chunk => chunk.joiner.includes('\n')));
    assert.deepEqual(splitForTranslation('   '), []);
  });

  it('monta a URL pública com o par de idiomas escolhido', () => {
    const url = buildTranslationUrl('Hallo Welt', 'de');

    assert.equal(url.origin + url.pathname, 'https://api.mymemory.translated.net/get');
    assert.match(url.searchParams.get('langpair'), /^de\|pt-BR$/);
    assert.equal(url.searchParams.get('q'), 'Hallo Welt');
  });

  it('aceita uma tradução válida e rejeita cota esgotada ou resposta falha', () => {
    assert.equal(parseTranslationResponse({
      quotaFinished: false,
      responseStatus: 200,
      responseData: { translatedText: 'Olá, mundo' },
    }), 'Olá, mundo');
    assert.throws(() => parseTranslationResponse({ quotaFinished: true }), /daily MyMemory quota/i);
    assert.throws(() => parseTranslationResponse({ responseStatus: 500, responseData: {} }), /did not return a result/i);
  });

  it('traduz cada bloco uma vez e junta o resultado', async () => {
    const urls = [];
    const fakeFetch = async (url) => {
      urls.push(String(url));
      return { ok: true, json: async () => ({
        quotaFinished: false,
        responseStatus: 200,
        responseData: { translatedText: `Parte ${urls.length}` },
      }) };
    };

    const result = await translateJobDescription(job.jobDescription, 'de', fakeFetch);

    assert.equal(result, 'Parte 1');
    assert.equal(urls.length, 1);
    assert.match(urls[0], /langpair=de%7Cpt-BR/);
  });

  it('preserva as quebras de parágrafo na tradução final', async () => {
    const text = 'Primeiro parágrafo com TypeScript.\n\nSegundo parágrafo com Vue.';
    const urls = [];
    const fakeFetch = async (url) => {
      urls.push(String(url));
      return { ok: true, json: async () => ({
        quotaFinished: false,
        responseStatus: 200,
        responseData: { translatedText: `TRAD ${urls.length}` },
      }) };
    };

    const result = await translateJobDescription(text, 'de', fakeFetch);

    assert.equal(urls.length, 2);
    assert.equal(result, 'TRAD 1\n\nTRAD 2');
  });

  it('oferece o botão manual sem alterar a descrição original', () => {
    const html = renderToStaticMarkup(React.createElement(JobDetail, {
      job,
      onBack: () => {},
      onEdit: () => {},
      onRequestDelete: () => {},
      onMoveStatus: async () => {},
    }));
    const detail = source('../src/components/job-detail.tsx');
    const component = source('../src/components/job-description-translation.tsx');

    assert.match(html, /Warum diese Stelle\?/);
    assert.match(html, /Translate job to Portuguese/);
    assert.match(html, /Source language/);
    assert.match(html, /aria-label="Job translation"/);
    assert.match(detail, /<JobDescriptionTranslation text=\{job\.jobDescription\} \/>/);
    assert.match(component, /Analysis continues to use the original posting/);
  });
});
