import { z } from 'zod';

const nonEmpty = z.string().refine(value => value.trim().length > 0, 'Required field.');
const documentKind = z.enum(['cv', 'letter']);
const sourceKind = z.enum(['text', 'pdf']);
const section = z.enum(['header', 'summary', 'experience', 'education', 'skills', 'projects', 'evidence', 'body']);
const status = z.enum(['complete', 'partial']);
const dimensionId = z.enum(['jd_relevance', 'impact_experience', 'structure_ats', 'contact_completeness', 'hygiene_consistency']);
const requirement = z.strictObject({
  canonical_term: nonEmpty,
  jdPriority: z.enum(['must_have', 'nice_to_have']),
});

const checklistItem = z.strictObject({
  id: nonEmpty,
  dimension: dimensionId,
  status: z.enum(['pass', 'review', 'not_applicable']),
  observed: z.string(),
  threshold: z.string(),
  evidence: z.array(z.strictObject({ source: documentKind, excerpt: z.string() })),
  remediation: z.string().nullable(),
});

const score = z.strictObject({
  overall: z.number().min(0).max(100).nullable(),
  band: z.string().nullable(),
  rounding: z.literal('half_up_2dp'),
  dimensions: z.array(z.strictObject({
    id: dimensionId,
    label: nonEmpty,
    points: z.number().nonnegative(),
    maxPoints: z.number().positive(),
  }).refine(dimension => dimension.points <= dimension.maxPoints, 'Points above maximum.')),
});

const document = z.strictObject({
  input: z.strictObject({
    documentType: documentKind,
    sourceKind,
    jdLanguage: z.enum(['pt', 'en', 'unknown']),
    jdCharCount: z.number().int().nonnegative(),
  }),
  status,
  score,
  document_diagnostics: z.strictObject({
    wordCount: z.number().int().nonnegative(),
    bulletCount: z.number().int().nonnegative(),
    extractionQuality: z.enum(['text_input', 'pdf_extracted', 'pdf_without_text']),
    warnings: z.array(z.string()),
  }),
  skills_and_requirements: z.strictObject({
    matched: z.array(requirement.extend({ matched_variant: nonEmpty, section, excerpt: z.string() })),
    missingFromDocument: z.array(requirement),
    uncatalogedTerms: z.array(z.string()),
  }),
  checklist: z.array(checklistItem),
});

const contactMetadata = z.strictObject({
  hasName: z.boolean(),
  hasValidEmail: z.boolean(),
  hasPhoneOrProfessionalLink: z.boolean(),
  hasLocationOrRemote: z.boolean(),
});

const provenanceEntry = z.strictObject({
  source: documentKind,
  sourceKind,
  kind: z.enum(['skill_match', 'checklist_evidence']),
  reference: nonEmpty,
  section: section.optional(),
  matchedVariant: nonEmpty.optional(),
  excerpt: z.string(),
});

export const auditExportSchema = z.strictObject({
  schemaVersion: nonEmpty,
  rubric_version: nonEmpty,
  taxonomyVersion: nonEmpty,
  exportedAt: z.iso.datetime({ offset: true }),
  engine: z.strictObject({ mode: z.literal('deterministic'), aiAssistEnabled: z.literal(false) }),
  status,
  context: z.strictObject({
    company: nonEmpty.nullable(),
    role: nonEmpty.nullable(),
    documentsAnalyzed: z.array(documentKind).min(1).max(2),
  }),
  score: score.extend({ combinedFormula: z.string().nullable() }),
  documents: z.partialRecord(documentKind, document),
  crossChecks: z.array(checklistItem),
  contact_metadata: z.partialRecord(documentKind, contactMetadata),
  provenance: z.array(provenanceEntry),
}).superRefine((report, ctx) => {
  const documentKinds = Object.keys(report.documents);
  const listedKinds = new Set(report.context.documentsAnalyzed);
  const hasMatchingDocuments = listedKinds.size === report.context.documentsAnalyzed.length
    && listedKinds.size === documentKinds.length
    && report.context.documentsAnalyzed.every(kind => report.documents[kind]?.input.documentType === kind);
  if (!hasMatchingDocuments) {
    ctx.addIssue({ code: 'custom', path: ['context', 'documentsAnalyzed'], message: 'A lista deve corresponder aos documentos analisados.' });
  }
  if (Object.keys(report.contact_metadata).length !== documentKinds.length
      || !report.context.documentsAnalyzed.every(kind => report.contact_metadata[kind])) {
    ctx.addIssue({ code: 'custom', path: ['contact_metadata'], message: 'Informe os metadados de contato de cada documento analisado.' });
  }
  const dimensionIds = new Set(report.score.dimensions.map(dimension => dimension.id));
  if (report.status === 'complete' && (report.score.dimensions.length !== 5 || dimensionIds.size !== 5)) {
    ctx.addIssue({ code: 'custom', path: ['score', 'dimensions'], message: 'Complete report must contain the five analysis dimensions.' });
  }
});
