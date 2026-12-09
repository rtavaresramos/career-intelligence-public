import { availableDocumentVersions } from '../domain/grader/document-versions.ts';
import type { ProfileRepository } from '../domain/profile.ts';
import type { StorageRepository } from '../domain/types.ts';
import type { EvaluationInput, EvaluationRepository, EvaluationSnapshot, GraderInput } from '../domain/grader/schema.ts';
import { evaluateDocuments } from '../domain/grader/scorer.ts';

export class DemoEvaluationRepository implements EvaluationRepository {
  private snapshots: EvaluationSnapshot[] = [];
  constructor(private jobs: StorageRepository, private profile: ProfileRepository) {}

  async list(id: string): Promise<EvaluationSnapshot[]> {
    return this.snapshots.filter(row => row.applicationId === id);
  }

  async add(id: string, input: EvaluationInput): Promise<EvaluationSnapshot> {
    const job = await this.jobs.getApplication(id);
    if (!job) throw new Error('Job not found.');
    const profile = await this.profile.read();
    const documents: GraderInput['documents'] = {};
    const sources: NonNullable<GraderInput['sources']> = {};
    const documentVersions: EvaluationSnapshot['documentVersions'] = {};
    for (const kind of ['cv', 'letter'] as const) {
      const entry = input.documents[kind];
      if (!entry) continue;
      if ('text' in entry) {
        documents[kind] = entry.text;
        sources[kind] = entry.sourceKind;
      }
      else {
        const document = availableDocumentVersions(profile).find(value => value.id === entry.versionId && value.kind === kind);
        if (!document) throw new Error('The selected document is not available. Choose another or paste the text.');
        documents[kind] = document.text;
        sources[kind] = document.sourceKind;
        documentVersions[kind] = document.id;
      }
    }
    const outcome = evaluateDocuments({ jobDescription: input.jobDescription, role: job.role, company: job.company, documents, sources });
    if (!outcome.ok) throw new Error(outcome.message);
    const snapshot = { id: globalThis.crypto.randomUUID(), applicationId: id, evaluatedAt: new Date().toISOString(), documentVersions, report: outcome.report };
    this.snapshots.unshift(snapshot);
    return snapshot;
  }

  clear() {
    this.snapshots = [];
  }

  async countAll(): Promise<number> {
    return this.snapshots.length;
  }
}
