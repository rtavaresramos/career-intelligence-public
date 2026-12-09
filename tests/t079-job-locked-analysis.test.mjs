import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
import { describe, it } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

register(new URL('./tsx-loader.mjs', import.meta.url));

const { CurriculumAnalysis } = await import('../src/components/curriculum-analysis.tsx');
const { JobDetail } = await import('../src/components/job-detail.tsx');

function source(relativePath) {
  return readFileSync(new URL(relativePath, import.meta.url), 'utf8');
}

function noop() {}

const job = {
  id: 'demo-job-01',
  company: 'Empresa sintética',
  role: 'Vaga sintética',
  jobDescription: 'Descrição sintética da vaga aberta.',
  status: 'Para avaliar',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  statusEvents: [],
};

describe('análise vinculada à vaga aberta', () => {
  it('destaca cargo e empresa e exibe o widget automático sem exigir botão de analisar', () => {
    const html = renderToStaticMarkup(React.createElement(CurriculumAnalysis, {
      job,
      jobLocked: true,
      evaluations: {},
    }));

    assert.match(html, /Resume analysis/);
    assert.match(html, /Vaga sintética/);
    assert.match(html, /Empresa sintética/);
    assert.match(html, /Change documents/);
    assert.doesNotMatch(html, /Analyze resume with this job/);
    assert.doesNotMatch(html, /Continue to job description/);
    assert.doesNotMatch(html, /Back to documents/);
    assert.doesNotMatch(html, /Analysis history/);
  });

  it('mantém o fluxo genérico fora da vaga aberta', () => {
    const html = renderToStaticMarkup(React.createElement(CurriculumAnalysis, { evaluations: {} }));

    assert.doesNotMatch(html, /Change documents/);
    assert.match(html, /Compare your resume/);
  });

  it('usa a descrição travada da vaga no cálculo automático e abre o detalhe no modal', () => {
    const src = source('../src/components/curriculum-analysis.tsx');

    assert.match(src, /linkedJob && job \? job\.jobDescription : jd/);
    assert.match(src, /View full analysis/);
    assert.match(src, /job && !linkedJob \? 'grid items-start gap-4 md:grid-cols-2' : 'grid gap-4'/);
  });

  it('abre o resultado em modal e esconde o histórico na vaga vinculada', () => {
    const src = source('../src/components/curriculum-analysis.tsx');
    const modal = source('../src/components/analysis-result-modal.tsx');

    assert.match(src, /<AnalysisResultModal open onOpenChange=\{setModalOpen\}/);
    assert.match(src, /if \(linkedJob && job\)/);
    assert.match(modal, /<Modal open=\{open\}/);
    assert.match(modal, /<AnalysisResult/);
  });

  it('usa o espaço da tela e não quebra palavras nas colunas curtas da tabela', () => {
    const modal = source('../src/components/analysis-result-modal.tsx');
    const report = source('../src/components/analysis-report.tsx');

    assert.match(modal, /max-h-\[min\(92dvh,1100px\)\]/);
    assert.match(modal, /lg:max-w-7xl/);
    assert.match(modal, /xl:max-w-\[min\(1440px,96vw\)\]/);
    assert.doesNotMatch(report, /<Table[^>]*\[overflow-wrap:anywhere\]/);
    assert.equal((report.match(/whitespace-nowrap/g) || []).length, 4);
  });

  it('coloca o painel unificado no topo da segunda coluna, acima do histórico de etapas', () => {
    const html = renderToStaticMarkup(React.createElement(JobDetail, {
      job,
      analysis: React.createElement('div', null, 'painel de análise'),
      onBack: noop,
      onEdit: noop,
      onRequestDelete: noop,
      onMoveStatus: async () => {},
    }));

    const history = html.indexOf('Stage history');
    const panel = html.indexOf('id="analysis-panel"');
    assert.ok(history > -1, 'histórico renderizado');
    assert.ok(panel > -1 && panel < history, 'painel unificado vem no topo da segunda coluna, antes do histórico');
    assert.match(html, /lg:col-start-2/);
  });

  it('foca o painel quando a ação da vaga é acionada', () => {
    const app = source('../src/app.tsx');
    const detail = source('../src/components/job-detail.tsx');

    assert.match(app, /setAnalysisFocusToken\(\(token\) => token \+ 1\)/);
    assert.match(detail, /analysisPanelRef\.current\?\.scrollIntoView/);
  });
});
