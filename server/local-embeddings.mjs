import { createHash } from 'node:crypto';
import { cosineSimilarity, mergeHybridScores } from '../src/domain/hybrid-rag.ts';
import { rankEvidenceForJob } from '../src/domain/hr-screen-playbook.ts';
import { desiredPositions } from '../src/domain/profile.ts';

const DEFAULT_OLLAMA_BASE_URL = 'http://127.0.0.1:11434';
const DEFAULT_EMBED_MODEL = 'qwen3-embedding:0.6b';
const EMBED_TIMEOUT_MS = 4_000;

function sha256(text) {
  return createHash('sha256').update(text).digest('hex');
}

function normalizeOllamaRoot(env = process.env) {
  const raw = env.OLLAMA_BASE_URL?.trim() || env.OPENAI_BASE_URL?.trim() || DEFAULT_OLLAMA_BASE_URL;
  try {
    const parsed = new URL(raw);
    if (parsed.hostname !== '127.0.0.1' && parsed.hostname !== 'localhost' && parsed.hostname !== '::1') {
      return DEFAULT_OLLAMA_BASE_URL;
    }
    return `${parsed.protocol}//${parsed.host}`;
  } catch {
    return DEFAULT_OLLAMA_BASE_URL;
  }
}

export async function fetchOllamaEmbeddings({
  texts,
  model = DEFAULT_EMBED_MODEL,
  baseUrl = DEFAULT_OLLAMA_BASE_URL,
  fetchImpl = fetch,
  timeoutMs = EMBED_TIMEOUT_MS,
}) {
  if (!texts.length) return [];
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchImpl(`${baseUrl.replace(/\/$/, '')}/api/embed`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, input: texts }),
      signal: controller.signal,
    });
    if (!response.ok) return null;
    const data = await response.json();
    const vectors = Array.isArray(data?.embeddings)
      ? data.embeddings
      : Array.isArray(data?.embedding)
        ? [data.embedding]
        : null;
    if (!vectors || vectors.length !== texts.length) return null;
    return vectors;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export function createEmbeddingStore(db, options = {}) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS evidence_embeddings (
      evidence_id TEXT PRIMARY KEY,
      content_hash TEXT NOT NULL,
      model TEXT NOT NULL,
      vector TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);

  const readAll = db.prepare('SELECT evidence_id, content_hash, model, vector FROM evidence_embeddings');
  const upsert = db.prepare(`
    INSERT INTO evidence_embeddings (evidence_id, content_hash, model, vector, updated_at)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT (evidence_id) DO UPDATE SET
      content_hash = excluded.content_hash,
      model = excluded.model,
      vector = excluded.vector,
      updated_at = excluded.updated_at
  `);
  const deleteAll = db.prepare('DELETE FROM evidence_embeddings');

  const embedFn = options.embed ?? fetchOllamaEmbeddings;

  async function rankHybrid(job, evidence, { limit = 6, env = process.env } = {}) {
    const lexicalRefs = rankEvidenceForJob(job, evidence, Math.max(evidence.length, limit));
    if (!evidence.length) {
      return { retrievalMode: 'lexical', model: null, items: [] };
    }

    const model = env.CAREER_EMBED_MODEL?.trim() || DEFAULT_EMBED_MODEL;
    const baseUrl = normalizeOllamaRoot(env);

    const cachedRows = new Map(
      readAll.all().map((row) => [row.evidence_id, row]),
    );

    const vectorsById = new Map();
    const missing = [];
    for (const item of evidence) {
      const hash = sha256(item.text);
      const cached = cachedRows.get(item.id);
      if (cached && cached.content_hash === hash && cached.model === model) {
        try {
          const parsed = JSON.parse(cached.vector);
          if (Array.isArray(parsed) && parsed.length > 0) {
            vectorsById.set(item.id, parsed);
            continue;
          }
        } catch {
          // Re-embed corrupted vector row
        }
      }
      missing.push({ id: item.id, text: item.text, hash });
    }

    const queryText = `${job.role}\n${job.company}\n${job.location ?? ''}\n${job.jobDescription}`.slice(0, 6_000);
    const batchInputs = [queryText, ...missing.map((item) => item.text.slice(0, 4_000))];
    const embedded = await embedFn({ texts: batchInputs, model, baseUrl });

    if (!embedded || embedded.length !== batchInputs.length) {
      return mergeHybridScores(lexicalRefs, null, limit, { model: null });
    }

    const [queryVector, ...itemVectors] = embedded;
    const now = new Date().toISOString();
    for (let i = 0; i < missing.length; i += 1) {
      const item = missing[i];
      const vec = itemVectors[i];
      if (Array.isArray(vec) && vec.length > 0) {
        vectorsById.set(item.id, vec);
        upsert.run(item.id, item.hash, model, JSON.stringify(vec), now);
      }
    }

    const semanticById = new Map();
    for (const item of evidence) {
      const vec = vectorsById.get(item.id);
      if (vec) {
        semanticById.set(item.id, cosineSimilarity(queryVector, vec));
      }
    }

    return mergeHybridScores(lexicalRefs, semanticById, limit, { model });
  }

  async function embedCached(entries, { model, baseUrl }) {
    const cachedRows = new Map(
      readAll.all().map((row) => [row.evidence_id, row]),
    );
    const vectorsById = new Map();
    const missing = [];
    for (const entry of entries) {
      const hash = sha256(entry.text);
      const cached = cachedRows.get(entry.id);
      if (cached && cached.content_hash === hash && cached.model === model) {
        try {
          const parsed = JSON.parse(cached.vector);
          if (Array.isArray(parsed) && parsed.length > 0) {
            vectorsById.set(entry.id, parsed);
            continue;
          }
        } catch {
          // Re-embed corrupted vector row
        }
      }
      missing.push({ ...entry, hash });
    }
    if (missing.length) {
      const embedded = await embedFn({
        texts: missing.map((item) => item.text.slice(0, 4_000)),
        model,
        baseUrl,
      });
      if (!embedded || embedded.length !== missing.length) return null;
      const now = new Date().toISOString();
      for (let i = 0; i < missing.length; i += 1) {
        const vec = embedded[i];
        if (Array.isArray(vec) && vec.length > 0) {
          vectorsById.set(missing[i].id, vec);
          upsert.run(missing[i].id, missing[i].hash, model, JSON.stringify(vec), now);
        }
      }
    }
    return vectorsById;
  }

  async function matchPositionSemantic(job, profile, { env = process.env } = {}) {
    const positions = desiredPositions(profile);
    if (!positions.length || !job?.role?.trim()) return null;

    const model = env.CAREER_EMBED_MODEL?.trim() || DEFAULT_EMBED_MODEL;
    const baseUrl = normalizeOllamaRoot(env);
    const summarySnippet = [profile?.experience, profile?.skills].filter(Boolean).join(' ').trim().slice(0, 500);
    const jobText = [
      `Job title: ${job.role}`,
      job.company ? `Company: ${job.company}` : '',
      job.jobDescription ? `Role description: ${job.jobDescription.slice(0, 1_800)}` : '',
    ].filter(Boolean).join('\n');

    const entries = [
      { id: `job-fit:${job.id ?? sha256(jobText).slice(0, 16)}`, text: jobText },
      ...positions.map((role, index) => ({
        id: `pref-role:${index}:${sha256(role).slice(0, 12)}`,
        text: summarySnippet ? `Target role: ${role}\nCandidate profile: ${summarySnippet}` : `Target role: ${role}`,
      })),
    ];

    const vectors = await embedCached(entries, { model, baseUrl });
    if (!vectors) return null;
    const jobVec = vectors.get(entries[0].id);
    if (!jobVec) return null;

    let bestSimilarity = -1;
    let matchedRole = positions[0];
    for (let i = 0; i < positions.length; i += 1) {
      const roleVec = vectors.get(entries[i + 1].id);
      if (!roleVec) continue;
      const sim = cosineSimilarity(jobVec, roleVec);
      if (sim > bestSimilarity) {
        bestSimilarity = sim;
        matchedRole = positions[i];
      }
    }
    if (bestSimilarity < 0) return null;

    const outcome = bestSimilarity >= 0.58 ? 'match' : bestSimilarity >= 0.45 ? 'partial' : 'mismatch';
    return {
      outcome,
      similarity: Math.round(bestSimilarity * 100) / 100,
      matchedRole,
      model,
    };
  }

  async function rankApplicationsHybrid(query, applications, { limit = 8, env = process.env } = {}) {
    if (!applications.length) {
      return { retrievalMode: 'lexical', model: null, items: [] };
    }

    const cleanQuery = String(query ?? '').trim();
    const queryLower = cleanQuery.toLowerCase();
    const queryTokens = queryLower
      .normalize('NFD')
      .replace(/\p{Diacritic}/gu, '')
      .split(/[^a-z0-9+#.-]+/)
      .filter((t) => t.length >= 2);

    const lexicalById = new Map();
    for (const app of applications) {
      const companyLower = (app.company ?? '').toLowerCase();
      const roleLower = (app.role ?? '').toLowerCase();
      const statusLower = (app.status ?? '').toLowerCase();
      const docText = `${app.company} ${app.role} ${app.status} ${app.location ?? ''} ${app.jobSummary ?? app.jobDescription ?? ''}`.toLowerCase();
      let score = 0;
      if (companyLower && queryLower.includes(companyLower)) score += 30;
      if (roleLower && queryLower.includes(roleLower)) score += 15;
      for (const tok of queryTokens) {
        if (companyLower.includes(tok)) score += 10;
        else if (roleLower.includes(tok)) score += 5;
        else if (statusLower.includes(tok)) score += 4;
        else if (docText.includes(tok)) score += 2;
      }
      if (/follow[- ]?up|outreach|mensagem|enviei|sent/i.test(cleanQuery) && (app.status === 'Aplicado' || app.status === 'Follow-up')) {
        score += 8;
      }
      lexicalById.set(app.id, score);
    }

    const model = env.CAREER_EMBED_MODEL?.trim() || DEFAULT_EMBED_MODEL;
    const baseUrl = normalizeOllamaRoot(env);
    const entries = applications.map((app) => ({
      id: `job-rag:${app.id}`,
      text: [
        `Company: ${app.company}`,
        `Role: ${app.role}`,
        `Stage: ${app.status}`,
        app.location ? `Location: ${app.location}` : '',
        `Description: ${String(app.jobSummary || app.jobDescription || '').slice(0, 1_800)}`,
      ].filter(Boolean).join('\n'),
    }));

    let queryVector = null;
    let vectors = null;
    try {
      const queryResult = await embedFn({ texts: [cleanQuery.slice(0, 2_000)], model, baseUrl });
      if (queryResult?.[0]?.length) {
        queryVector = queryResult[0];
        vectors = await embedCached(entries, { model, baseUrl });
      }
    } catch {
      queryVector = null;
      vectors = null;
    }

    const maxLexical = Math.max(1, ...lexicalById.values());
    const scored = applications.map((app, index) => {
      const lex = lexicalById.get(app.id) ?? 0;
      const vec = vectors?.get(entries[index].id);
      const sem = queryVector && vec ? cosineSimilarity(queryVector, vec) : null;
      const combined = sem !== null
        ? (lex / maxLexical) * 1.4 + sem * 2.0 + (lex >= 20 ? 3 : 0)
        : lex;
      return { app, score: combined };
    });

    scored.sort((a, b) => b.score - a.score);
    return {
      retrievalMode: queryVector && vectors ? 'hybrid' : 'lexical',
      model: queryVector && vectors ? model : null,
      items: scored.slice(0, Math.max(1, limit)).map((entry) => entry.app),
    };
  }

  return {
    rankHybrid,
    rankApplicationsHybrid,
    matchPositionSemantic,
    erase() {
      deleteAll.run();
    },
  };
}
