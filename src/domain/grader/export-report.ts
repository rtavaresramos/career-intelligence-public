import { containsDirectContact } from './normalizer.ts';
import { auditExportSchema } from './audit-export-schema.ts';
import type { ChecklistItem, ContactMetadata, DocumentKind, DocumentReport, DocumentSource, GraderReport, Section } from './schema.ts';

const DOCUMENT_KINDS: DocumentKind[] = ['cv', 'letter'];
const KIND_LABELS: Record<DocumentKind, string> = { cv: 'Resume', letter: 'Cover letter' };
const STATUS_LABELS: Record<ChecklistItem['status'], string> = { pass: 'Met', review: 'Review', not_applicable: 'Not applicable' };

export interface ProvenanceEntry {
  source: DocumentKind;
  sourceKind: DocumentSource;
  kind: 'skill_match' | 'checklist_evidence';
  reference: string;
  section?: Section;
  matchedVariant?: string;
  excerpt: string;
}

export interface AuditExportDocument {
  input: DocumentReport['input'];
  status: DocumentReport['status'];
  score: DocumentReport['score'];
  document_diagnostics: DocumentReport['document_diagnostics'];
  skills_and_requirements: DocumentReport['skills_and_requirements'];
  checklist: ChecklistItem[];
}

export interface AuditExportPayload {
  schemaVersion: string;
  rubric_version: string;
  taxonomyVersion: string;
  exportedAt: string;
  engine: { mode: 'deterministic'; aiAssistEnabled: false };
  status: 'complete' | 'partial';
  context: {
    company: string | null;
    role: string | null;
    documentsAnalyzed: DocumentKind[];
  };
  score: GraderReport['score'];
  documents: Partial<Record<DocumentKind, AuditExportDocument>>;
  crossChecks: ChecklistItem[];
  contact_metadata: Partial<Record<DocumentKind, ContactMetadata>>;
  provenance: ProvenanceEntry[];
}

export interface AuditExportOptions {
  company?: string;
  role?: string;
  exportedAt?: string;
}

function sanitizeExcerpt(value: string) {
  return containsDirectContact(value) ? '[trecho omitido por conter dado de contato]' : value;
}

function sanitizeChecklist(items: ChecklistItem[]): ChecklistItem[] {
  return items.map(item => ({
    ...item,
    evidence: item.evidence.map(ev => ({ source: ev.source, excerpt: sanitizeExcerpt(ev.excerpt) })),
  }));
}

export function buildAuditExport(report: GraderReport, options: AuditExportOptions = {}): AuditExportPayload {
  const exportedAt = options.exportedAt ?? new Date().toISOString();
  const documentsAnalyzed = DOCUMENT_KINDS.filter(kind => Boolean(report.documents[kind]));
  const documents: Partial<Record<DocumentKind, AuditExportDocument>> = {};
  const contact_metadata: Partial<Record<DocumentKind, ContactMetadata>> = {};
  const provenance: ProvenanceEntry[] = [];
  const crossChecks = sanitizeChecklist(report.crossChecks ?? []);

  for (const kind of documentsAnalyzed) {
    const doc = report.documents[kind]!;
    const cleanChecklist = sanitizeChecklist(doc.checklist);
    const cleanMatched = doc.skills_and_requirements.matched.map(match => ({
      ...match,
      excerpt: sanitizeExcerpt(match.excerpt),
    }));

    contact_metadata[kind] = { ...doc.contact_metadata };
    documents[kind] = {
      input: { ...doc.input },
      status: doc.status,
      score: {
        ...doc.score,
        dimensions: doc.score.dimensions.map(dim => ({ ...dim })),
      },
      document_diagnostics: {
        ...doc.document_diagnostics,
        warnings: [...doc.document_diagnostics.warnings],
      },
      skills_and_requirements: {
        matched: cleanMatched,
        missingFromDocument: doc.skills_and_requirements.missingFromDocument.map(req => ({ ...req })),
        uncatalogedTerms: [...doc.skills_and_requirements.uncatalogedTerms],
      },
      checklist: cleanChecklist,
    };

    for (const match of cleanMatched) {
      provenance.push({
        source: kind,
        sourceKind: doc.input.sourceKind,
        kind: 'skill_match',
        reference: match.canonical_term,
        section: match.section,
        matchedVariant: match.matched_variant,
        excerpt: match.excerpt,
      });
    }

    for (const item of cleanChecklist) {
      for (const ev of item.evidence) {
        provenance.push({
          source: ev.source,
          sourceKind: report.documents[ev.source]?.input.sourceKind ?? doc.input.sourceKind,
          kind: 'checklist_evidence',
          reference: item.id,
          excerpt: ev.excerpt,
        });
      }
    }
  }

  for (const item of crossChecks) {
    for (const ev of item.evidence) {
      const exists = provenance.some(entry => entry.kind === 'checklist_evidence' && entry.reference === item.id && entry.source === ev.source && entry.excerpt === ev.excerpt);
      if (exists) continue;
      provenance.push({
        source: ev.source,
        sourceKind: report.documents[ev.source]?.input.sourceKind ?? 'text',
        kind: 'checklist_evidence',
        reference: item.id,
        excerpt: ev.excerpt,
      });
    }
  }

  return {
    schemaVersion: report.schemaVersion,
    rubric_version: report.rubric_version,
    taxonomyVersion: report.taxonomyVersion,
    exportedAt,
    engine: { mode: 'deterministic', aiAssistEnabled: false },
    status: report.status,
    context: {
      company: options.company?.trim() || null,
      role: options.role?.trim() || null,
      documentsAnalyzed,
    },
    score: {
      ...report.score,
      dimensions: report.score.dimensions.map(dim => ({ ...dim })),
    },
    documents,
    crossChecks,
    contact_metadata,
    provenance,
  };
}

export function validateAuditExport(input: unknown): { ok: true; data: AuditExportPayload } | { ok: false; errors: string[] } {
  const validation = auditExportSchema.safeParse(input);
  if (!validation.success) {
    return {
      ok: false,
      errors: validation.error.issues.map(issue => `${issue.path.join('.') || 'Report'}: ${issue.message}`),
    };
  }
  return { ok: true, data: validation.data };
}

export function formatAuditExportJson(report: GraderReport, options: AuditExportOptions = {}): string {
  const payload = buildAuditExport(report, options);
  const checked = validateAuditExport(payload);
  if (!checked.ok) throw new Error(`Invalid export contract: ${checked.errors.join(' ')}`);
  return JSON.stringify(checked.data, null, 2);
}

function formatScore(value: number) {
  return value.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function formatAuditExportMarkdown(report: GraderReport, options: AuditExportOptions = {}): string {
  const checked = validateAuditExport(buildAuditExport(report, options));
  if (!checked.ok) throw new Error(`Invalid export contract: ${checked.errors.join(' ')}`);
  const payload = checked.data;

  const lines: string[] = [
    '# Resume analysis report',
    '',
    '## Metadados de auditoria',
    '',
    `- \`schemaVersion\`: ${payload.schemaVersion}`,
    `- \`rubric_version\`: ${payload.rubric_version}`,
    `- \`taxonomyVersion\`: ${payload.taxonomyVersion}`,
    `- Timestamp: ${payload.exportedAt}`,
    `- Modo do motor: ${payload.engine.mode} (IA assistida: desativada)`,
    `- Estado: ${payload.status === 'complete' ? 'Complete' : 'Partial analysis'}`,
  ];
  if (payload.context.company) lines.push(`- Empresa: ${payload.context.company}`);
  if (payload.context.role) lines.push(`- Cargo: ${payload.context.role}`);
  lines.push(`- Documentos analisados: ${payload.context.documentsAnalyzed.map(kind => KIND_LABELS[kind]).join(' e ')}`);

  lines.push('', '## Resultado geral', '');
  if (payload.score.overall !== null) {
    lines.push(`- Nota final: **${formatScore(payload.score.overall)} de 100** (${payload.score.band})`);
  } else {
    lines.push('- Final score: Partial analysis · No final score');
  }
  if (payload.score.combinedFormula) {
    lines.push(`- Combined formula: ${payload.score.combinedFormula}`);
  }

  if (payload.score.dimensions.length > 0) {
    lines.push('', '## Analysis criteria (5 dimensions)', '', '| Criterion | Points | Maximum |', '|---|---:|---:|');
    for (const dim of payload.score.dimensions) {
      lines.push(`| ${dim.label} | ${formatScore(dim.points)} | ${dim.maxPoints} |`);
    }
  }

  if (payload.crossChecks.length > 0) {
    lines.push('', '## Cross-check (Resume ↔ Cover letter)', '');
    for (const item of payload.crossChecks) {
      lines.push(`- **${STATUS_LABELS[item.status]}** · ${item.observed}`);
      if (item.remediation) lines.push(`  - Suggested action: ${item.remediation}`);
      for (const ev of item.evidence) {
        lines.push(`  - Evidence (${KIND_LABELS[ev.source]}): "${ev.excerpt}"`);
      }
    }
  }

  for (const kind of payload.context.documentsAnalyzed) {
    const doc = payload.documents[kind]!;
    lines.push('', `## ${KIND_LABELS[kind]}`, '');
    lines.push(doc.score.overall !== null ? `- Score: ${formatScore(doc.score.overall)} of 100 (${doc.score.band})` : '- Score: Partial analysis');
    if (doc.score.dimensions.length > 0) {
      lines.push('', '| Criterion | Points | Maximum |', '|---|---:|---:|');
      for (const dim of doc.score.dimensions) {
        lines.push(`| ${dim.label} | ${formatScore(dim.points)} | ${dim.maxPoints} |`);
      }
    }
    lines.push('', '### Checklist', '');
    for (const item of doc.checklist) {
      const action = item.remediation ? ` — ${item.remediation}` : '';
      lines.push(`- [${STATUS_LABELS[item.status]}] ${item.observed} (${item.threshold})${action}`);
    }
  }

  lines.push('', '## Dados de contato reconhecidos (metadados segregados)', '');
  for (const kind of payload.context.documentsAnalyzed) {
    const meta = payload.contact_metadata[kind]!;
    lines.push(`- ${KIND_LABELS[kind]}: Name=${meta.hasName ? 'Yes' : 'No'}, Email=${meta.hasValidEmail ? 'Yes' : 'No'}, Phone/link=${meta.hasPhoneOrProfessionalLink ? 'Yes' : 'No'}, Location/remote=${meta.hasLocationOrRemote ? 'Yes' : 'No'}`);
  }

  lines.push('', '## Provenance matrix', '');
  if (payload.provenance.length === 0) {
    lines.push('- No literal evidence recorded.');
  } else {
    lines.push('| Document | Origin | Reference | Literal excerpt |', '|---|---|---|---|');
    for (const entry of payload.provenance) {
      const safeCell = entry.excerpt.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
      lines.push(`| ${KIND_LABELS[entry.source]} | ${entry.sourceKind} | ${entry.reference} | ${safeCell} |`);
    }
  }

  return `${lines.join('\n')}\n`;
}

export function buildExportFilename(format: 'md' | 'json', options: AuditExportOptions = {}) {
  const datePart = (options.exportedAt ?? new Date().toISOString()).slice(0, 10);
  const slug = options.company
    ? `-${options.company.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 32)}`
    : '';
  return `analise-curriculo${slug}-${datePart}.${format}`;
}
