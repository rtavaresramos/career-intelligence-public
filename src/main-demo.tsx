import * as React from 'react';
import { createRoot } from 'react-dom/client';
import { DemoStorageAdapter } from './adapters/demo-storage.ts';
import { DemoEvaluationRepository } from './adapters/demo-evaluations.ts';
import { DemoProfileRepository } from './adapters/demo-profile.ts';
import { DemoRoadmapRepository } from './adapters/demo-roadmap.ts';
import { browserPdfExtractor } from './adapters/pdf-browser.ts';
import { App } from './app.tsx';
import './styles.css';

const repository = new DemoStorageAdapter();

const profileRepository = new DemoProfileRepository(() => {
  evaluationRepository.clear();
  void repository.resetPreferenceSignals();
});
const roadmapRepository = new DemoRoadmapRepository();
const evaluationRepository = new DemoEvaluationRepository(repository, profileRepository);

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App repository={repository} profileRepository={profileRepository} roadmapRepository={roadmapRepository} evaluationRepository={evaluationRepository} pdfExtractor={browserPdfExtractor} />
  </React.StrictMode>,
);
