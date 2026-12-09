import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createResumeOptimizer } from '../server/resume-optimization.mjs';
import { createBffHandler } from '../server/bff.mjs';
import { prepareDocuments, preparedText, resumeReady } from '../src/domain/prepared-documents.ts';
import { emptyProfileState } from '../src/domain/profile.ts';
import { syntheticCv } from './grader-fixtures.mjs';

const job = {
  status: 'Em preparo',
  role: 'Engenheiro de software',
  company: 'Private company',
  jobDescription: 'Engenheiro de software. Requisitos obrigatórios para esta vaga: TypeScript, React, PostgreSQL, Kubernetes, Docker, Redis, Python e Terraform.',
};
const profile = {
  ...emptyProfileState(),
  activeDocuments: { cv: 'cv', letter: null },
  documents: [{ id: 'cv', kind: 'cv', title: 'Resume', text: syntheticCv, version: 1 }],
  evidence: [
    ...Array.from({ length: 4 }, (_, index) => ({ id: String(index), text: 'Implementei mudanças em PostgreSQL e React para produtos internos.' })),
    { id: '4', text: 'Reduzi em 45% o tempo de infraestrutura com Docker e Redis.' },
    { id: '5', text: 'Implementei serviços com Terraform e Kubernetes para reduzir custos.' },
    { id: '6', text: 'Construí processos de Python para reduzir o trabalho manual em 28%.' },
  ],
};
const repository = { getApplication: () => job, profiles: { read: () => profile } };
const env = { OPENAI_API_KEY: 'synthetic-key' };

test('download eligibility uses the resume score at the 70-point boundary', () => {
  for (const [score, expected] of [[null, false], [69.99, false], [70, true], [70.01, true]]) {
    assert.equal(resumeReady(score), expected);
  }
  const withLetter = prepareDocuments(job, {
    ...profile,
    activeDocuments: { cv: 'cv', letter: 'letter' },
    documents: [...profile.documents, { id: 'letter', kind: 'letter', title: 'Letter', text: 'Hello, I am applying for this job.', version: 1 }],
  });
  assert.equal(withLetter.resumeReport.score.overall, prepareDocuments(job, profile).resumeReport.score.overall);
});

const coverTemplate = {
  id: 'letter', kind: 'letter', title: 'Letter', version: 1,
  text: 'Nome: Pessoa Sintetica\ncontato@exemplo.test\n\nDear Hiring Team,\nI built web applications using React.\nThank you for your consideration.',
};
const profileWithLetter = {
  ...profile,
  activeDocuments: { cv: 'cv', letter: coverTemplate.id },
  documents: [...profile.documents, coverTemplate],
};
const letterParagraphs = [
  { text: 'I am applying for the engineering opening and would welcome the opportunity to discuss your work.', sources: [] },
  { text: 'I built web applications using React and can bring that experience to the team.', sources: ['letter'] },
  { text: 'Thank you for considering my application. I would welcome a conversation about the role.', sources: [] },
];
const edits = [
  { line: 8, text: 'Construí produtos com TypeScript, React e PostgreSQL para mais de 200 clientes de teste.', sources: ['cv:8', 'evidence:0'] },
  { line: 10, text: 'Reduzi o tempo de carregamento em 25% e reduzi em 45% o tempo de infraestrutura com Docker e Redis.', sources: ['cv:10', 'evidence:4'] },
];

test('the Personal HTTP route revises both documents, preserves resume structure and reaches the 80-point tailoring target', async () => {
  const request = [];
  const optimizeResume = createResumeOptimizer({
    repository: { ...repository, profiles: { read: () => profileWithLetter } }, env,
    revise: async ({ input, model }) => {
      request.push(input);
      assert.equal(model, 'gpt-5.4');
      assert.match(input.job.description, /Kubernetes/);
      assert.equal(input.job.company, job.company);
      assert.equal(input.evidence[4].text, profile.evidence[4].text);
      assert.match(input.letter, /React/);
      assert.doesNotMatch(JSON.stringify(input), /contato@exemplo|Pessoa Sintetica|github.com/);
      return request.length === 1 ? { resume: [], letter: [] } : { resume: edits, letter: letterParagraphs };
    },
  });
  const handler = createBffHandler({ repository, optimizeResume, logger: { info() {}, warn() {}, error() {} } });
  let status;
  let body;
  await handler({
    url: '/api/applications/synthetic/resume-optimization',
    method: 'POST',
    headers: { host: '127.0.0.1:4190' },
  }, {
    writeHead(code) { status = code; },
    end(payload) { body = JSON.parse(payload); },
  });
  assert.equal(status, 200);
  assert.equal(request.length, 2);
  assert.equal(request[1].previousProposal.evaluation.score, 77.71);
  assert.ok(body.draft.resumeReport.score.overall >= 80);
  const cv = preparedText(body.draft.documents.cv);
  assert.match(cv, /Equipe A 2023–2025/);
  assert.match(cv, /contato@exemplo.test/);
  assert.match(cv, /Docker e Redis/);
  assert.ok(preparedText(body.draft.documents.letter, false).includes(letterParagraphs[1].text));
  assert.equal(profile.documents[0].text, syntheticCv);
});

test('rejects unsupported metrics, uncited skills, and edits to headings', async () => {
  for (const edit of [
    { ...edits[0], text: 'Construí produtos para 950 clientes de teste.' },
    { ...edits[0], text: 'Construí produtos com Kubernetes.' },
    { ...edits[0], line: 6 },
  ]) {
    const optimize = createResumeOptimizer({ repository, env, revise: async () => ({ resume: [edit], letter: [] }) });
    assert.deepEqual(await optimize('job'), { draft: null });
  }
});

test('keeps a valid letter even when the resume does not improve', async () => {
  const optimize = createResumeOptimizer({
    repository: { ...repository, profiles: { read: () => profileWithLetter } }, env,
    revise: async () => ({ resume: [], letter: letterParagraphs }),
  });
  const { draft } = await optimize('job');
  assert.equal(draft.resumeReport.score.overall, prepareDocuments(job, profile).resumeReport.score.overall);
  assert.match(preparedText(draft.documents.letter), /would welcome a conversation/);
});

test('preserves useful output when the retry fails and rejects outdated results', async () => {
  let current = job;
  const store = { ...repository, getApplication: () => current, profiles: { read: () => profileWithLetter } };
  let calls = 0;
  const optimize = createResumeOptimizer({
    repository: store, env,
    revise: async () => {
      calls++;
      if (calls === 2) throw new Error('private details');
      return { resume: [], letter: letterParagraphs };
    },
  });
  current = { ...job, jobDescription: 'This detailed description uses words outside our skill catalog and needs clearer context.' };
  assert.deepEqual(await optimize('job'), { draft: null });
  assert.equal(calls, 0);
  current = job;
  assert.ok((await optimize('job')).draft.documents.letter);
  const stale = createResumeOptimizer({
    repository: store, env, revise: async () => {
      current = { ...job, company: 'Changed during optimization' };
      return { resume: edits, letter: letterParagraphs };
    },
  });
  await assert.rejects(stale('job'), /job or profile changed/);
});

test('fills primary letter fields for the job without editing the saved template', () => {
  const template = [
    '[Company Name]', '[Hiring Manager Name or Hiring Team]', '[Postal Code & City]',
    'Berlin, [Date]', 'Application for [Job Title]', 'Dear [Ms/Mr Last Name | Hiring Team],',
    'I build web applications. What draws me to [Company Name] is [1 specific sentence about their product].',
    '[Optional for frontend roles: Include this paragraph.]',
    'I can start on [Start Date]. Thank you for your consideration.',
  ].join('\n');
  const letter = { id: 'template', kind: 'letter', title: 'Letter', text: template, version: 1 };
  const draft = prepareDocuments(job, {
    ...profile,
    activeDocuments: { cv: 'cv', letter: letter.id },
    documents: [...profile.documents, letter],
  });
  const result = preparedText(draft.documents.letter);
  assert.ok(result.includes(job.company));
  assert.ok(result.includes(job.role));
  assert.match(result, /Dear Hiring Team,/);
  assert.match(result, /I build web applications\./);
  assert.match(result, /Thank you for your consideration\./);
  assert.doesNotMatch(result, /\[|What draws me|start on/);
  assert.equal(letter.text, template);
});

test('rejects a tailored cover letter whose score does not strictly improve over baseline', async () => {
  const strongLetter = {
    id: 'letter-strong',
    kind: 'letter',
    title: 'Strong Letter',
    version: 1,
    text: [
      'Pessoa Sintetica',
      'Berlin | contato@exemplo.test',
      '',
      'Private company',
      'Hiring Team',
      '9 December 2026',
      'Application for Engenheiro de software',
      '',
      'Dear Hiring Team,',
      '',
      'I built TypeScript, React, PostgreSQL, Docker, Redis, Kubernetes, Python, and Terraform systems that reduced infrastructure time by 45% and manual work by 28%.',
      '',
      'I led full-stack delivery across 200 test clients and improved load times by 25%.',
      '',
      'Thank you for your consideration. I look forward to discussing how I can help Private company.',
      '',
      'Kind regards,',
      'Pessoa Sintetica',
    ].join('\n'),
  };
  const strongProfile = {
    ...profile,
    activeDocuments: { cv: 'cv', letter: strongLetter.id },
    documents: [...profile.documents, strongLetter],
  };
  const weakParagraphs = [
    { text: 'I am excited to apply for this engineering opportunity at Private company.', sources: [] },
    { text: 'I have experience building web applications and collaborating with product teams.', sources: ['letter'] },
    { text: 'Thank you for your time and consideration.', sources: [] },
  ];

  const optimize = createResumeOptimizer({
    repository: { ...repository, profiles: { read: () => strongProfile } },
    env,
    revise: async () => ({ resume: [], letter: weakParagraphs }),
  });

  const result = await optimize('job');
  assert.deepEqual(result, { draft: null });
});

test('bans em-dashes and double hyphens in tailored resume/letter and deslops prepared text while preserving date ranges', async () => {
  const optimize = createResumeOptimizer({
    repository: { ...repository, profiles: { read: () => profileWithLetter } },
    env,
    revise: async () => ({
      resume: [{ ...edits[0], text: 'Construí produtos — com TypeScript, React e PostgreSQL para mais de 200 clientes de teste.' }],
      letter: [
        { text: 'I am applying -- excited to join Private company.', sources: [] },
        { text: 'I built web applications using React.', sources: ['letter'] },
        { text: 'Thank you for your consideration.', sources: [] },
      ],
    }),
  });
  assert.deepEqual(await optimize('job'), { draft: null });

  const cleaned = preparedText({
    kind: 'cv',
    title: 'Resume',
    parts: [
      {
        text: 'Equipe A 2023–2025\nPortuguese — Native · English — C1\nBFF Anti-Spam — Balancing Abuse Prevention -- fast',
        origin: 'v1',
        referenceId: '1',
      },
    ],
  });
  assert.match(cleaned, /2023–2025/);
  assert.doesNotMatch(cleaned, /\u2014|--/);
  assert.match(cleaned, /Portuguese - Native/);
});

