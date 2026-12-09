import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@personal-platform/ui';
import type { EvaluationRepository } from '../domain/grader/schema.ts';
import type { PdfExtractorPort } from '../domain/pdf/contract.ts';
import type { ProfileRepository } from '../domain/profile.ts';
import type { JobApplication } from '../domain/types.ts';
import { CurriculumAnalysis } from './curriculum-analysis.tsx';

interface StandaloneGraderViewProps {
  applications: JobApplication[];
  analysisJobId: string;
  onSelectJobId: (id: string) => void;
  profileRepository?: ProfileRepository;
  evaluationRepository: EvaluationRepository;
  pdfExtractor?: PdfExtractorPort;
}

export function StandaloneGraderView({
  applications,
  analysisJobId,
  onSelectJobId,
  profileRepository,
  evaluationRepository,
  pdfExtractor,
}: StandaloneGraderViewProps) {
  const analysisJob = applications.find((item) => item.id === analysisJobId);

  return (
    <main id="main-content" tabIndex={-1} aria-label="Resume analysis" className="grid grid-cols-1 gap-4 outline-none">
      <div className="grid min-w-0 max-w-md grid-cols-1 gap-1">
        <label id="ci-analysis-job-label" htmlFor="ci-analysis-job">
          Job to save the analysis (optional)
        </label>
        <Select
          value={analysisJob?.id ?? '__none__'}
          onValueChange={(value) => onSelectJobId(value === '__none__' ? '' : value)}
        >
          <SelectTrigger id="ci-analysis-job" aria-labelledby="ci-analysis-job-label">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="__none__">Analyze without saving to a job</SelectItem>
            {applications.map((job) => (
              <SelectItem key={job.id} value={job.id}>
                {job.role} · {job.company}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <CurriculumAnalysis
        key={analysisJob?.id ?? 'standalone'}
        job={analysisJob}
        profile={profileRepository}
        evaluations={evaluationRepository}
        pdfExtractor={pdfExtractor}
      />
    </main>
  );
}
