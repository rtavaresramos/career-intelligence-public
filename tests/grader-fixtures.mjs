import { bandFor, combineScores, evaluateDocuments, rescaleTextStructure, roundScore } from '../src/domain/grader/scorer.ts';

export const jobDescription = 'Engenheiro de software\nRequisitos obrigatórios: TypeScript e React em serviços e produtos web.\nDesejável: PostgreSQL.';
export const syntheticCv = `Nome: Pessoa Sintetica
contato@exemplo.test
Remoto
https://github.com/example-sintetico/typescript
Resumo
Engenheiro de software com experiência em desenvolvimento de serviços para empresas.
Experiência
Equipe A 2023–2025
- Construí produtos com TS e React para mais de 200 clientes de teste.
Equipe B 2020–2022
- Reduzi o tempo de carregamento em 25% com revisão da infraestrutura.
Competências
TypeScript, React, SQLite
Formação
Curso de engenharia de software`;

export function goldenResults() {
  const thresholds = [49.994, 49.995, 69.994, 69.995, 84.994, 84.995].map(value => {
    const rounded = roundScore(value);
    return [rounded, bandFor(rounded)];
  });
  const outcome = evaluateDocuments({ jobDescription, documents: { cv: syntheticCv } });
  return {
    thresholds,
    combined: roundScore(combineScores(80, 60)),
    rescaled: rescaleTextStructure(12),
    charBounds: [79, 80, 119, 120].map(count => {
      const value = evaluateDocuments({ jobDescription: 'React '.padEnd(count, 'a'), documents: { cv: syntheticCv } });
      return value.ok ? [value.report.status, value.report.documents.cv.document_diagnostics.warnings.length] : value.field;
    }),
    outcome,
  };
}
