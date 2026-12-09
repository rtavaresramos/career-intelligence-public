export type DocumentKind = 'cv' | 'letter';
export type DocumentSource = 'text' | 'pdf';
export type Section = 'header' | 'summary' | 'experience' | 'education' | 'skills' | 'projects' | 'evidence' | 'body';
export type Priority = 'must_have' | 'nice_to_have';
export type DimensionId = 'jd_relevance' | 'impact_experience' | 'structure_ats' | 'contact_completeness' | 'hygiene_consistency';

export interface GraderInput {
  jobDescription: string;
  role?: string;
  company?: string;
  documents: Partial<Record<DocumentKind, string>>;
  sources?: Partial<Record<DocumentKind, DocumentSource>>;
}

export interface ChecklistItem {
  id: string;
  dimension: DimensionId;
  status: 'pass' | 'review' | 'not_applicable';
  observed: string;
  threshold: string;
  evidence: { source: DocumentKind; excerpt: string }[];
  remediation: string | null;
}

export interface DimensionScore {
  id: DimensionId;
  label: string;
  points: number;
  maxPoints: number;
}

export interface ContactMetadata {
  hasName: boolean;
  hasValidEmail: boolean;
  hasPhoneOrProfessionalLink: boolean;
  hasLocationOrRemote: boolean;
}

export interface Requirement {
  canonical_term: string;
  jdPriority: Priority;
}

export interface SkillMatch extends Requirement {
  matched_variant: string;
  section: Section;
  excerpt: string;
}

export interface DocumentReport {
  input: { documentType: DocumentKind; sourceKind: DocumentSource; jdLanguage: 'pt' | 'en' | 'unknown'; jdCharCount: number };
  status: 'complete' | 'partial';
  contact_metadata: ContactMetadata;
  document_diagnostics: { wordCount: number; bulletCount: number; extractionQuality: 'text_input' | 'pdf_extracted' | 'pdf_without_text'; warnings: string[] };
  skills_and_requirements: { matched: SkillMatch[]; missingFromDocument: Requirement[]; uncatalogedTerms: string[] };
  checklist: ChecklistItem[];
  score: { overall: number | null; band: string | null; rounding: 'half_up_2dp'; dimensions: DimensionScore[] };
}

export interface GraderReport {
  schemaVersion: string;
  rubric_version: string;
  taxonomyVersion: string;
  engine: { mode: 'deterministic'; aiAssistEnabled: false };
  status: 'complete' | 'partial';
  documents: Partial<Record<DocumentKind, DocumentReport>>;
  crossChecks?: ChecklistItem[];
  score: { overall: number | null; band: string | null; rounding: 'half_up_2dp'; combinedFormula: string | null; dimensions: DimensionScore[] };
  aiAugmentation: null;
}

export type GraderOutcome =
  | { ok: true; report: GraderReport }
  | { ok: false; field: 'jobDescription' | DocumentKind | 'documents'; message: string };

export interface EvaluationSnapshot {
  id: string;
  applicationId: string;
  evaluatedAt: string;
  documentVersions: Partial<Record<DocumentKind, string>>;
  report: GraderReport;
}

export interface EvaluationInput {
  jobDescription: string;
  documents: Partial<Record<DocumentKind, { text: string; sourceKind?: DocumentSource } | { versionId: string }>>;
}

export interface EvaluationRepository {
  list(applicationId: string): Promise<EvaluationSnapshot[]>;
  add(applicationId: string, input: EvaluationInput): Promise<EvaluationSnapshot>;
  countAll(): Promise<number>;
}
