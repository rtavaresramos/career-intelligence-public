export interface InterviewRequirement {
  id: string;
  label: string;
  excerpt: string;
  support: string | null;
  sourceKind: 'cv' | 'evidence' | null;
  anchorId: string | null;
  skillToDemonstrate: string;
  supportedQuestion: string | null;
  supportedPreparationPrompt: string | null;
  gapExplanation: string;
  gapQuestion: string;
  gapPreparationPrompt: string;
}

export interface InterviewPrepFixture {
  id: 'EN06' | 'PT11';
  lang: 'en' | 'pt-BR';
  role: string;
  description: string;
  cv: string;
  evidence: string | null;
  requirements: readonly InterviewRequirement[];
}

export interface InterviewPrepSelection { description: boolean; cv: boolean; evidence: boolean; }

export interface InterviewRequestSnapshot {
  fixtureId: InterviewPrepFixture['id'];
  selection: InterviewPrepSelection;
  revision: number;
}

export interface InterviewSessionContext {
  open: boolean;
  fixtureId: InterviewPrepFixture['id'] | null;
  selection: InterviewPrepSelection;
  revision: number;
  assistanceEnabled: boolean;
}

export type ResolvedInterviewRequirement = Pick<
  InterviewRequirement,
  'id' | 'label' | 'excerpt' | 'support' | 'anchorId' | 'gapExplanation'
>;

export interface InterviewPracticeQuestion {
  id: string;
  requirementLabel: string;
  requirementExcerpt: string;
  anchorId: string | null;
  anchorQuote: string | null;
  skillToDemonstrate: string;
  question: string;
  preparationPrompt: string;
  isGap: boolean;
  isGeneral: boolean;
}

export interface LocalInterviewFallback {
  checklist: readonly Pick<InterviewRequirement, 'id' | 'label' | 'excerpt'>[];
  generalQuestions: readonly { id: string; label: string; question: string; isGeneral: true }[];
}

export type InterviewPrepOutcome =
  | { kind: 'supported'; items: readonly ResolvedInterviewRequirement[]; questions: readonly InterviewPracticeQuestion[] }
  | { kind: 'empty' | 'failed' | 'disabled'; reason: string; localFallback: LocalInterviewFallback };

export const DEFAULT_INTERVIEW_PREP_SELECTION: InterviewPrepSelection = { description: true, cv: true, evidence: true };

export const GENERAL_INTERVIEW_QUESTIONS: LocalInterviewFallback['generalQuestions'] = [
  { id: 'general-1', label: 'General question (not personalized to the job)', question: 'Which recent deliverable best represents how you solve technical or product problems?', isGeneral: true },
  { id: 'general-2', label: 'General question (not personalized to the job)', question: 'How do you prioritize decisions when requirements compete or information is incomplete?', isGeneral: true },
];

export const interviewPrepFixtures: readonly InterviewPrepFixture[] = [
  {
    id: 'EN06',
    lang: 'en',
    role: 'Engenharia frontend e acessibilidade',
    description: 'React is required. Accessibility testing is preferred.',
    cv: 'Built an interface in React.',
    evidence: 'Tested onboarding with a keyboard',
    requirements: [
      {
        id: 'en06-react',
        label: 'React (required)',
        excerpt: 'React is required.',
        support: 'Built an interface in React.',
        sourceKind: 'cv',
        anchorId: 'EN06-CV',
        skillToDemonstrate: 'Building React interfaces with structural clarity',
        supportedQuestion: 'In the React interface recorded in EN06-CV, which component and state decisions mattered most?',
        supportedPreparationPrompt: 'Prepare um exemplo real da interface citada em EN06-CV, destacando estrutura de componentes e trade-offs.',
        gapExplanation: 'The resume excerpt was not included in this excerpt to prove React experience.',
        gapQuestion: 'Which real example of React development can you bring to the interview?',
        gapPreparationPrompt: 'Select a real React project from your history to present.',
      },
      {
        id: 'en06-a11y',
        label: 'Accessibility testing (nice to have)',
        excerpt: 'Accessibility testing is preferred.',
        support: 'Tested onboarding with a keyboard',
        sourceKind: 'evidence',
        anchorId: 'EN06-EV',
        skillToDemonstrate: 'Practical keyboard accessibility verification in interface flows',
        supportedQuestion: 'In the keyboard test for onboarding recorded in EN06-EV, which focus or navigation barriers did you verify and adjust?',
        supportedPreparationPrompt: 'Prepare a real account based on the EN06-EV keyboard test, describing the flow and practical criteria verified.',
        gapExplanation: 'The verified keyboard-test evidence was not included in this excerpt to support accessibility testing.',
        gapQuestion: 'Which real example of interface accessibility testing can you share?',
        gapPreparationPrompt: 'Choose a real accessibility verification case you conducted.',
      },
    ],
  },
  {
    id: 'PT11',
    lang: 'pt-BR',
    role: 'Produto e design',
    description: 'We need experience with product metrics.',
    cv: 'I created a visual prototype of a flow.',
    evidence: null,
    requirements: [
      {
        id: 'pt11-metrics',
        label: 'Product metrics (required)',
        excerpt: 'We need experience with product metrics.',
        support: null,
        sourceKind: null,
        anchorId: null,
        skillToDemonstrate: 'Defining and using product metrics to guide decisions',
        supportedQuestion: null,
        supportedPreparationPrompt: null,
        gapExplanation: 'The resume excerpt (PT11-CV) records creating a visual prototype, but does not prove product metrics experience.',
        gapQuestion: 'Which real example can you present of defining, tracking, or using product metrics to evaluate a flow or decision?',
        gapPreparationPrompt: 'Bring a real episode from your history involving product metrics; the prototype does not write experiences, numbers, or answers on your behalf.',
      },
    ],
  },
];

export function canApplyInterviewResponse(
  request: InterviewRequestSnapshot,
  current: InterviewSessionContext,
): boolean {
  return (
    current.open &&
    current.assistanceEnabled &&
    current.fixtureId === request.fixtureId &&
    current.revision === request.revision &&
    current.selection.description === request.selection.description &&
    current.selection.cv === request.selection.cv &&
    current.selection.evidence === request.selection.evidence
  );
}

export function buildLocalInterviewFallback(fixture: InterviewPrepFixture): LocalInterviewFallback {
  return {
    checklist: fixture.requirements.map(({ id, label, excerpt }) => ({ id, label, excerpt })),
    generalQuestions: GENERAL_INTERVIEW_QUESTIONS,
  };
}

export function evaluateInterviewPrep(
  fixture: InterviewPrepFixture,
  selection: InterviewPrepSelection,
  options: { unavailable?: boolean; assistanceEnabled?: boolean } = {},
): InterviewPrepOutcome {
  const localFallback = buildLocalInterviewFallback(fixture);
  if (!(options.assistanceEnabled ?? true)) {
    return { kind: 'disabled', reason: 'Simulated assistance is off. Showing the local result.', localFallback };
  }
  if (options.unavailable) {
    return { kind: 'failed', reason: 'The simulated suggestion became unavailable. Showing the local result without automatic retry.', localFallback };
  }
  if (!selection.description || fixture.requirements.length === 0) {
    return { kind: 'empty', reason: 'The job description is missing or insufficient in the excerpt. Select the description or use the local result with general questions.', localFallback };
  }

  const items: ResolvedInterviewRequirement[] = [];
  const questions: InterviewPracticeQuestion[] = [];
  for (const req of fixture.requirements) {
    const supported =
      req.support !== null &&
      ((req.sourceKind === 'cv' && selection.cv) || (req.sourceKind === 'evidence' && selection.evidence && fixture.evidence !== null));
    items.push({ id: req.id, label: req.label, excerpt: req.excerpt, support: supported ? req.support : null, anchorId: supported ? req.anchorId : null, gapExplanation: req.gapExplanation });
    questions.push({
      id: req.id,
      requirementLabel: req.label,
      requirementExcerpt: req.excerpt,
      anchorId: supported ? req.anchorId : null,
      anchorQuote: supported ? req.support : null,
      skillToDemonstrate: req.skillToDemonstrate,
      question: supported && req.supportedQuestion ? req.supportedQuestion : req.gapQuestion,
      preparationPrompt: supported && req.supportedPreparationPrompt ? req.supportedPreparationPrompt : req.gapPreparationPrompt,
      isGap: !supported,
      isGeneral: false,
    });
  }
  return { kind: 'supported', items, questions };
}
