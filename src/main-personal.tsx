import * as React from 'react';
import { createRoot } from 'react-dom/client';
import { HttpStorageAdapter } from './adapters/http-storage.ts';
import { HttpEvaluationRepository } from './adapters/http-evaluations.ts';
import { HttpProfileRepository } from './adapters/http-profile.ts';
import { HttpRoadmapRepository } from './adapters/http-roadmap.ts';
import { httpPdfExtractor } from './adapters/pdf-http.ts';
import { App } from './app.tsx';
import { InterviewPrepPrototypeContext } from './components/interview-prep-prototype-slot.tsx';
import { JobFitPrototypeContext } from './components/job-fit-prototype-slot.tsx';
import { optimizeJobResume } from './adapters/http-resume-optimizer.ts';
import { personalApiClient } from './adapters/personal-api-client.ts';
import { registerPersonalApi } from './domain/personal-api-registry.ts';
import { RoleSuggestionsPrototypeContext } from './components/role-suggestions-prototype-slot.tsx';
import './styles.css';

registerPersonalApi(personalApiClient);

const repository = new HttpStorageAdapter('/api/applications');

const profileRepository = new HttpProfileRepository();
const roadmapRepository = new HttpRoadmapRepository();
const evaluationRepository = new HttpEvaluationRepository();
const searchParams = new URLSearchParams(window.location.search);
const fitPrototype = searchParams.get('prototipo-aderencia') === '1'
  ? React.lazy(() => import('./components/job-fit-prototype.tsx'))
  : null;
const interviewPrototype = searchParams.get('prototipo-entrevista') === '1'
  ? React.lazy(() => import('./components/interview-prep-prototype.tsx'))
  : null;
const roleSuggestionsPrototype = searchParams.get('prototipo-cargos') === '1'
  ? React.lazy(() => import('./components/role-suggestions-prototype.tsx'))
  : null;

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <JobFitPrototypeContext.Provider value={fitPrototype}>
      <InterviewPrepPrototypeContext.Provider value={interviewPrototype}>
        <RoleSuggestionsPrototypeContext.Provider value={roleSuggestionsPrototype}>
          <App optimizeResume={optimizeJobResume} repository={repository} profileRepository={profileRepository} roadmapRepository={roadmapRepository} evaluationRepository={evaluationRepository} pdfExtractor={httpPdfExtractor} />
        </RoleSuggestionsPrototypeContext.Provider>
      </InterviewPrepPrototypeContext.Provider>
    </JobFitPrototypeContext.Provider>
  </React.StrictMode>,
);
