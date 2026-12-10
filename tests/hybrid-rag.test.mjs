import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { createEmbeddingStore } from '../server/local-embeddings.mjs';
import { cosineSimilarity, mergeHybridScores } from '../src/domain/hybrid-rag.ts';

test('cosineSimilarity computes exact similarity and handles edge cases', () => {
  assert.equal(cosineSimilarity([1, 0], [1, 0]), 1);
  assert.equal(cosineSimilarity([1, 0], [0, 1]), 0);
  assert.equal(cosineSimilarity([], []), 0);
  assert.equal(cosineSimilarity([1, 2], [1]), 0);
});

test('mergeHybridScores fuses lexical + semantic scores and falls back cleanly when offline', () => {
  const lexical = [
    { id: 'a', title: 'Lexical strong', snippet: 'a', score: 10 },
    { id: 'b', title: 'Semantic strong', snippet: 'b', score: 2 },
  ];

  const hybrid = mergeHybridScores(
    lexical,
    new Map([
      ['a', 0.2],
      ['b', 0.98],
    ]),
    2,
    { model: 'qwen3-embedding:0.6b' },
  );
  assert.equal(hybrid.retrievalMode, 'hybrid');
  assert.equal(hybrid.model, 'qwen3-embedding:0.6b');
  assert.equal(hybrid.items[0].id, 'b');
  assert.ok(hybrid.items[0].hybridScore > hybrid.items[1].hybridScore);

  const fallback = mergeHybridScores(lexical, null, 2);
  assert.equal(fallback.retrievalMode, 'lexical');
  assert.equal(fallback.model, null);
  assert.equal(fallback.items[0].id, 'a');
  assert.equal(fallback.items[0].semanticScore, null);
});

test('createEmbeddingStore caches vectors by SHA-256 hash, invalidates on edit, and falls back offline', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'ci-hybrid-rag-'));
  const db = new DatabaseSync(path.join(dir, 'test.db'));
  const calls = [];
  let offline = false;

  const store = createEmbeddingStore(db, {
    embed: async ({ texts }) => {
      calls.push(texts.length);
      if (offline) return null;
      return texts.map((text) =>
        /abuse|spam|rate/i.test(text) ? [1, 0, 0] : [0, 1, 0],
      );
    },
  });

  const job = {
    company: 'Example GmbH',
    role: 'AI Product Engineer',
    location: 'Berlin',
    jobDescription: 'Prevent automated abuse on public forms.',
  };

  const evidence = [
    { id: 'ev-1', text: 'BFF rate limiting and spam defense\nStopped automated form abuse with rate limits.' },
    { id: 'ev-2', text: 'Design System Tokens\nBuilt visual component tokens.' },
  ];

  try {
    // 1st call: embeds query + 2 uncached chunks = 3 inputs
    const first = await store.rankHybrid(job, evidence, { limit: 2 });
    assert.equal(first.retrievalMode, 'hybrid');
    assert.equal(calls[0], 3);
    assert.equal(first.items[0].id, 'ev-1');

    // 2nd call with same chunks: 100% cache hit -> embeds ONLY query (1 input)
    const second = await store.rankHybrid(job, evidence, { limit: 2 });
    assert.equal(second.retrievalMode, 'hybrid');
    assert.equal(calls[1], 1);
    assert.equal(second.items[0].id, 'ev-1');

    // 3rd call with 1 modified chunk: embeds query + 1 changed chunk = 2 inputs
    const updatedEvidence = [
      evidence[0],
      { id: 'ev-2', text: 'Design System Tokens v2\nUpdated visual tokens and spam-resistant inputs.' },
    ];
    await store.rankHybrid(job, updatedEvidence, { limit: 2 });
    assert.equal(calls[2], 2);

    // 4th call with Ollama offline: graceful fallback to lexical mode
    offline = true;
    const fallback = await store.rankHybrid(job, updatedEvidence, { limit: 2 });
    assert.equal(fallback.retrievalMode, 'lexical');
    assert.equal(fallback.items.length, 2);

    // Erase wipes embedding cache cleanly
    store.erase();
    const remaining = db.prepare('SELECT count(*) AS cnt FROM evidence_embeddings').get();
    assert.equal(remaining.cnt, 0);
  } finally {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('matchPositionSemantic recognizes semantically similar titles and upgrades compareJobPreferences', async () => {
  const { compareJobPreferences } = await import('../src/domain/job-preference-match.ts');
  const dir = mkdtempSync(path.join(tmpdir(), 'ci-sem-pos-'));
  const db = new DatabaseSync(path.join(dir, 'test.db'));
  try {
    let embedCalls = 0;
    const store = createEmbeddingStore(db, {
      embed: async ({ texts }) => {
        embedCalls += 1;
        return texts.map((text) => {
          if (/AI Generalist|AI Product Engineer/i.test(text)) return [0.95, 0.31, 0];
          return [0.2, 0.9, 0.4];
        });
      },
    });

    const job = {
      id: 'job-sem-1',
      company: 'Example FinTech',
      role: "AI Generalist, Founders' Office (m/f/d)",
      location: 'Berlin, Germany',
      jobDescription: 'Build AI workflows, ship internal tools, and partner with founders in Berlin.',
    };
    const profile = {
      targetRole: 'AI Product Engineer',
      targetRoles: ['AI Product Engineer', 'Frontend Engineer'],
      summary: 'AI-native software engineer shipping TypeScript and LLM workflows.',
      locationFilter: 'Berlin, Germany',
      workPreference: { modalities: ['hibrido', 'remoto'], location: 'Berlin, Germany' },
    };

    // Deterministic title match alone says mismatch
    const base = compareJobPreferences(job, profile);
    assert.equal(base.criteria.find((c) => c.label === 'Position')?.outcome, 'mismatch');

    // Semantic embedding recognizes it as a strong match and caches vectors in SQLite
    const sem = await store.matchPositionSemantic(job, profile);
    assert.equal(sem?.outcome, 'match');
    assert.equal(sem?.matchedRole, 'AI Product Engineer');
    assert.equal(embedCalls, 1);

    const cached = await store.matchPositionSemantic(job, profile);
    assert.equal(cached?.outcome, 'match');
    assert.equal(embedCalls, 1, 'second call should hit SQLite embedding cache');

    const upgraded = compareJobPreferences(job, profile, { semanticPosition: sem });
    assert.equal(upgraded.criteria.find((c) => c.label === 'Position')?.outcome, 'match');
    assert.ok((upgraded.percentage ?? 0) > (base.percentage ?? 0));
  } finally {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('importJobFromUrl extracts LinkedIn guest HTML, JSON-LD, falls back to local AI, and blocks private URLs', async () => {
  const { importJobFromUrl, assertSafePublicUrl } = await import('../server/job-url-import.mjs');

  assert.throws(() => assertSafePublicUrl('http://127.0.0.1:4190/secret'), /Private or local/);
  assert.throws(() => assertSafePublicUrl('http://192.168.1.5/admin'), /Private or local/);

  // 1. LinkedIn guest posting HTML
  const liHtml = `
    <h2 class="top-card-layout__title">Senior AI Product Engineer</h2>
    <a class="topcard__org-name-link">Example Berlin GmbH</a>
    <span class="topcard__flavor topcard__flavor--bullet">Berlin, Germany</span>
    <div class="show-more-less-html__markup"><p>Build AI-native TypeScript products and LLM workflows with our Berlin product engineering team across 10+ enterprise markets.</p></div>
  `;
  const liResult = await importJobFromUrl({
    url: 'https://www.linkedin.com/jobs/view/4497409458/',
    fetchImpl: async () => ({ ok: true, status: 200, text: async () => liHtml }),
  });
  assert.equal(liResult.method, 'linkedin-guest');
  assert.equal(liResult.extracted.company, 'Example Berlin GmbH');
  assert.equal(liResult.extracted.role, 'Senior AI Product Engineer');
  assert.equal(liResult.extracted.location, 'Berlin, Germany');

  // 2. JSON-LD JobPosting
  const ldHtml = `
    <html><head><script type="application/ld+json">${JSON.stringify({
      '@context': 'https://schema.org',
      '@type': 'JobPosting',
      title: 'Staff Frontend Engineer',
      hiringOrganization: { '@type': 'Organization', name: 'Nordic Tech' },
      jobLocation: { '@type': 'Place', address: { addressLocality: 'Berlin', addressCountry: 'DE' } },
      jobLocationType: 'TELECOMMUTE',
      description: '<p>Lead our TypeScript and React design system across web apps with automated testing and CI/CD.</p>',
    })}</script></head><body></body></html>
  `;
  const ldResult = await importJobFromUrl({
    url: 'https://jobs.example.com/staff-frontend',
    fetchImpl: async () => ({ ok: true, status: 200, text: async () => ldHtml }),
  });
  assert.equal(ldResult.method, 'json-ld');
  assert.equal(ldResult.extracted.company, 'Nordic Tech');
  assert.equal(ldResult.extracted.role, 'Staff Frontend Engineer');
  assert.match(ldResult.extracted.location, /Berlin, DE/);
  assert.match(ldResult.extracted.location, /Remote/);

  // 3. Local AI fallback when no JSON-LD exists
  const customHtml = '<html><head><title>Careers at CustomCo</title></head><body><main><h1>AI Engineer</h1><p>Join CustomCo in Berlin to build TypeScript and Ollama workflows for European enterprise customers.</p></main></body></html>';
  const aiResult = await importJobFromUrl({
    url: 'https://customco.example/careers/ai',
    fetchImpl: async () => ({ ok: true, status: 200, text: async () => customHtml }),
    aiExtract: async () => ({
      company: 'CustomCo',
      role: 'AI Engineer',
      location: 'Berlin, Germany',
      jobDescription: 'Join CustomCo in Berlin to build TypeScript and Ollama workflows.',
      model: 'qwen3.5:9b',
    }),
  });
  assert.equal(aiResult.method, 'local-ai');
  assert.equal(aiResult.extracted.company, 'CustomCo');
  assert.equal(aiResult.extracted.role, 'AI Engineer');
});

test('application Q&A bank persists general + company_attached entries and assistant uses OCR + RAG', async () => {
  const { SqliteStorageRepository } = await import('../server/db.mjs');
  const { askApplicationAssistant } = await import('../server/application-assistant.mjs');
  const dir = mkdtempSync(path.join(tmpdir(), 'ci-assistant-'));
  const repo = new SqliteStorageRepository({ dataDir: dir });
  try {
    const job = repo.createApplication({
      company: 'Example FinTech',
      role: 'AI Product Engineer',
      location: 'Berlin (Remote)',
      jobDescription: 'Build reliable AI-assisted TypeScript workflows and agentic systems.',
    });

    const generalQa = repo.saveQaEntry({
      scope: 'general',
      question: 'What is your main tech stack?',
      answer: 'TypeScript, Node.js, React, Vue 3, PostgreSQL, SQLite, Ollama',
    });
    const companyQa = repo.saveQaEntry({
      scope: 'company_attached',
      applicationId: job.id,
      company: job.company,
      question: 'Why Example FinTech?',
      answer: 'High-trust financial workflows where reliable AI engineering matters.',
    });
    const otherCompanyQa = repo.saveQaEntry({
      scope: 'company_attached',
      applicationId: 'other-job',
      company: 'OtherCo',
      question: 'Why OtherCo?',
      answer: 'Different company answer.',
    });

    const visibleForJob = repo.listQaBank({ applicationId: job.id, company: job.company });
    assert.ok(visibleForJob.some((item) => item.id === generalQa.id));
    assert.ok(visibleForJob.some((item) => item.id === companyQa.id));
    assert.ok(!visibleForJob.some((item) => item.id === otherCompanyQa.id));

    let capturedPrompt = '';
    const reply = await askApplicationAssistant({
      repository: repo,
      applicationId: job.id,
      message: 'Help me answer this screenshot',
      imageDataUrl: 'data:image/png;base64,iVBORw0KGgo=',
      ocrFn: async () => 'What are your salary expectations?',
      chatFn: async ({ systemPrompt, userPrompt }) => {
        capturedPrompt = `${systemPrompt}\n${userPrompt}`;
        return { text: '€75,000 - €85,000 gross/year', model: 'qwen3.5:9b' };
      },
    });

    assert.equal(reply.extractedText, 'What are your salary expectations?');
    assert.match(capturedPrompt, /What is your main tech stack\?/);
    assert.match(capturedPrompt, /Why Example FinTech\?/);
    assert.match(capturedPrompt, /What are your salary expectations\?/);
    assert.equal(repo.listJobChat(job.id).length, 2);
  } finally {
    repo.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('board assistant HTTP route rejects invalid prompts through the BFF handler', async () => {
  const { Readable } = await import('node:stream');
  const { createBffHandler } = await import('../server/bff.mjs');
  const handler = createBffHandler({ repository: {}, logger: { info() {}, warn() {}, error() {} } });
  const request = Object.assign(Readable.from([Buffer.from(JSON.stringify({ message: ' ' }))]), {
    url: '/api/assistant/board',
    method: 'POST',
    headers: { host: '127.0.0.1:4190' },
  });
  let status;
  let body;
  await handler(request, {
    writeHead(code) { status = code; },
    end(payload) { body = JSON.parse(payload); },
  });
  assert.equal(status, 400);
  assert.equal(body.code, 'EMPTY_PROMPT');
});

test('board assistant lists follow-up outreach from saved stages and send dates', async () => {
  const { askBoardAssistant } = await import('../server/application-assistant.mjs');
  const result = await askBoardAssistant({
    repository: {
      listApplications: () => [
        { id: '1', company: 'Synthetic Quartz', role: 'Developer', status: 'Aplicado' },
        { id: '2', company: 'Synthetic Cedar', role: 'Developer', status: 'Follow-up', hiringContact: { sentAt: '2026-01-03' } },
        { id: '3', company: 'Synthetic Pine', role: 'Developer', status: 'Para avaliar' },
      ],
    },
    message: 'Which submitted applications still need follow-up outreach?',
  });
  assert.equal(result.retrievalMode, 'structured');
  assert.match(result.reply, /Synthetic Quartz/);
  assert.doesNotMatch(result.reply, /Synthetic Cedar|Synthetic Pine/);
  assert.deepEqual(result.matchedJobs.map((job) => job.id), ['1']);
});

test('askBoardAssistant uses Hybrid RAG over saved applications and checks historical Drive companies', async () => {
  const { askBoardAssistant } = await import('../server/application-assistant.mjs');
  const { SqliteStorageRepository } = await import('../server/db.mjs');
  const { DatabaseSync } = await import('node:sqlite');
  const { createEmbeddingStore } = await import('../server/local-embeddings.mjs');

  const dir = mkdtempSync(path.join(tmpdir(), 'ci-board-rag-'));
  const repo = new SqliteStorageRepository({ dataDir: dir });
  const embedDb = new DatabaseSync(':memory:');
  try {
    const store = createEmbeddingStore(embedDb, {
      embed: async ({ texts }) =>
        texts.map((text) => (/fastapi|langgraph/i.test(text) ? [1, 0, 0] : [0, 1, 0])),
    });

    const jobA = repo.createApplication({
      company: 'Nordic Agents GmbH',
      role: 'AI Platform Engineer',
      location: 'Berlin',
      jobDescription: 'Build FastAPI and LangGraph agent workflows with automated evals.',
    });
    repo.createApplication({
      company: 'Classic Web AG',
      role: 'Frontend Engineer',
      location: 'Berlin',
      jobDescription: 'Maintain Angular SPA forms and internal billing dashboards.',
    });

    const profileState = {
      ...repo.profiles.read(),
      historicalCompanies: [{ company: 'PastCorp GmbH', count: 1, roles: ['Senior Software Engineer'] }],
    };

    const ranked = await store.rankApplicationsHybrid('Which job asks for FastAPI and LangGraph?', repo.listApplications(''));
    assert.equal(ranked.retrievalMode, 'hybrid');
    assert.equal(ranked.items[0].id, jobA.id);

    let capturedSystem = '';
    const result = await askBoardAssistant({
      repository: {
        listApplications: (q) => repo.listApplications(q).map((app) => app.id === jobA.id ? {
          ...app,
          appliedAt: '2026-01-03T00:00:00Z',
          hiringContact: { role: 'Hiring Manager', sentAt: '2026-01-04T00:00:00Z' },
          statusEvents: [{ fromStatus: 'Aplicado', toStatus: 'Entrevista', occurredAt: '2026-01-08T00:00:00Z' }],
        } : app),
        profiles: { read: () => profileState },
        embeddings: store,
      },
      message: 'Did I apply to PastCorp, and which job asks for FastAPI?',
      chatFn: async ({ systemPrompt }) => {
        capturedSystem = systemPrompt;
        return { text: 'Yes, PastCorp appears in historical Drive applications, and Nordic Agents GmbH asks for FastAPI.', model: 'gemma4:e2b' };
      },
    });

    assert.equal(result.retrievalMode, 'hybrid');
    assert.equal(result.matchedJobs[0].company, 'Nordic Agents GmbH');
    assert.match(capturedSystem, /PastCorp GmbH/);
    assert.match(capturedSystem, /Nordic Agents GmbH/);
    assert.match(capturedSystem, /Applied: 2026-01-03/);
    assert.match(capturedSystem, /Hiring contact: Hiring Manager/);
    assert.match(capturedSystem, /Outreach: sent 2026-01-04/);
    assert.match(capturedSystem, /Status event: 2026-01-08[^\n]*Aplicado → Entrevista/);
  } finally {
    embedDb.close();
    repo.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
