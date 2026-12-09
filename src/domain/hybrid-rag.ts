import type { PlaybookEvidenceRef } from './hr-screen-playbook.ts';

export type RetrievalMode = 'hybrid' | 'lexical';

export interface HybridRagRef extends PlaybookEvidenceRef {
  lexicalScore: number;
  semanticScore: number | null;
  hybridScore: number;
}

export interface HybridRagResult {
  retrievalMode: RetrievalMode;
  model: string | null;
  items: HybridRagRef[];
}

export function cosineSimilarity(a: readonly number[], b: readonly number[]): number {
  if (!a.length || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i += 1) {
    const va = a[i];
    const vb = b[i];
    dot += va * vb;
    normA += va * va;
    normB += vb * vb;
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom > 0 ? dot / denom : 0;
}

export function mergeHybridScores(
  lexicalRefs: readonly PlaybookEvidenceRef[],
  semanticById: ReadonlyMap<string, number> | null,
  limit = 6,
  options: { lexicalWeight?: number; semanticWeight?: number; model?: string | null } = {},
): HybridRagResult {
  const lexicalWeight = options.lexicalWeight ?? 0.45;
  const semanticWeight = options.semanticWeight ?? 0.55;
  const maxLexical = lexicalRefs.reduce((max, item) => Math.max(max, item.score), 0);
  const hasSemantic = Boolean(semanticById && semanticById.size > 0);

  const merged: HybridRagRef[] = lexicalRefs.map((ref) => {
    const normalizedLexical = maxLexical > 0 ? ref.score / maxLexical : 0;
    const rawSemantic = hasSemantic ? (semanticById?.get(ref.id) ?? 0) : null;
    // Clamp cosine similarity to [0, 1] for fusion stability
    const normalizedSemantic = rawSemantic === null ? null : Math.max(0, Math.min(1, rawSemantic));
    const hybridScore =
      normalizedSemantic === null
        ? Number(normalizedLexical.toFixed(4))
        : Number((lexicalWeight * normalizedLexical + semanticWeight * normalizedSemantic).toFixed(4));

    return {
      ...ref,
      lexicalScore: ref.score,
      semanticScore: normalizedSemantic === null ? null : Number(normalizedSemantic.toFixed(4)),
      hybridScore,
    };
  });

  merged.sort((a, b) => b.hybridScore - a.hybridScore || b.lexicalScore - a.lexicalScore);

  return {
    retrievalMode: hasSemantic ? 'hybrid' : 'lexical',
    model: hasSemantic ? (options.model ?? null) : null,
    items: merged.slice(0, Math.max(1, limit)),
  };
}
