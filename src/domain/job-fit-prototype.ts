import { createDeclaredJobPriority } from './declared-job-priorities.ts';

export interface FitRequirement {
  label: string;
  excerpt: string;
  support: string | null;
  clarificationQuestion: string;
}

export interface FitFixture {
  id: 'EN04' | 'EN07';
  role: string;
  description: string;
  cv: string;
  targetRole: string;
  requirements: readonly FitRequirement[];
}

export const DEFAULT_FIT_SELECTION: FitSelection = {
  description: true,
  cv: true,
};

export const fitFixtures: readonly FitFixture[] = [
  {
    id: 'EN04',
    role: 'Product analysis',
    description: 'Product analytics is required. SQL is preferred.',
    cv: 'Created a product analytics report with SQL.',
    targetRole: 'Product analysis',
    requirements: [
      {
        label: 'Product analysis (required)',
        excerpt: 'Product analytics is required.',
        support: 'Created a product analytics report with SQL.',
        clarificationQuestion: 'Which real experience with product analysis can you include in the excerpt?',
      },
      {
        label: 'SQL (nice to have)',
        excerpt: 'SQL is preferred.',
        support: 'Created a product analytics report with SQL.',
        clarificationQuestion: 'Which real deliverable with SQL can you confirm for this job?',
      },
    ],
  },
  {
    id: 'EN07',
    role: 'Desenvolvimento Java',
    description: 'Java is required. JavaScript is not required.',
    cv: 'Wrote scripts in JavaScript.',
    targetRole: 'Engenharia frontend',
    requirements: [
      {
        label: 'Java (required)',
        excerpt: 'Java is required.',
        support: null,
        clarificationQuestion: 'The excerpt mentions JavaScript but does not prove Java. Which real experience with Java can you present?',
      },
    ],
  },
];

export interface FitSelection {
  description: boolean;
  cv: boolean;
}

export interface FitRequestSnapshot {
  fixtureId: FitFixture['id'];
  selection: FitSelection;
  revision: number;
}

export interface FitSessionContext {
  open: boolean;
  fixtureId: FitFixture['id'] | null;
  selection: FitSelection;
  revision: number;
  assistanceEnabled: boolean;
}

export type FitSimulationOutcome =
  | {
      kind: 'supported';
      items: readonly FitRequirement[];
      prioritySummary: string;
    }
  | {
      kind: 'empty' | 'failed' | 'disabled';
      reason: string;
      prioritySummary: string;
      localRequirements: readonly FitRequirement[];
    };

export function canApplyFitResponse(
  request: FitRequestSnapshot,
  current: FitSessionContext,
): boolean {
  return (
    current.open &&
    current.assistanceEnabled &&
    current.fixtureId === request.fixtureId &&
    current.revision === request.revision &&
    current.selection.description === request.selection.description &&
    current.selection.cv === request.selection.cv
  );
}

export function explainLocalPriority(fixture: FitFixture): string {
  const priority = createDeclaredJobPriority(fixture.targetRole, '')({
    role: fixture.role,
    jobDescription: fixture.description,
  });
  return priority > 0
    ? `The job matches the synthetic target role of ${fixture.targetRole}.`
    : `The job is available for review, without priority from the synthetic target role of ${fixture.targetRole}.`;
}

export function evaluateJobFit(
  fixture: FitFixture,
  selection: FitSelection,
  options: { unavailable?: boolean; assistanceEnabled?: boolean } = {},
): FitSimulationOutcome {
  const prioritySummary = explainLocalPriority(fixture);
  const assistanceEnabled = options.assistanceEnabled ?? true;

  if (!assistanceEnabled) {
    return {
      kind: 'disabled',
      reason: 'Simulated assistance is off. Showing the local result.',
      prioritySummary,
      localRequirements: fixture.requirements,
    };
  }

  if (options.unavailable) {
    return {
      kind: 'failed',
      reason: 'The simulated suggestion became unavailable. Showing the local result without automatic retry.',
      prioritySummary,
      localRequirements: fixture.requirements,
    };
  }

  if (!selection.description || fixture.requirements.length === 0) {
    return {
      kind: 'empty',
      reason: 'No job requirement was included in the excerpt. Select the description or use the local result.',
      prioritySummary,
      localRequirements: fixture.requirements,
    };
  }

  return {
    kind: 'supported',
    items: fixture.requirements.map((requirement) => ({
      ...requirement,
      support: selection.cv ? requirement.support : null,
    })),
    prioritySummary,
  };
}

export function simulateJobFit(
  fixture: FitFixture,
  selection: FitSelection,
  unavailable: boolean,
): readonly FitRequirement[] | null {
  const outcome = evaluateJobFit(fixture, selection, { unavailable });
  return outcome.kind === 'supported' ? outcome.items : null;
}
