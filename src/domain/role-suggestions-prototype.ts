import { emptyProfileState, suggestTargetRoles } from './profile.ts';

export interface RoleSuggestionSelection {
  context: boolean;
  cv: boolean;
  evidence: boolean;
}

export interface RoleSuggestionSource {
  id: string;
  label: string;
  excerpt: string;
}

export interface RoleSuggestionItem {
  title: string;
  rationale: string;
  sources: readonly RoleSuggestionSource[];
}

export interface RoleSuggestionFixture {
  id: 'EN03' | 'EN09';
  label: string;
  contextId: string;
  context: string;
  cvId: string;
  cv: string;
  evidenceId: string | null;
  evidence: string | null;
  initialTargetRole: string;
  suggestedRole: string | null;
}

export const DEFAULT_ROLE_SUGGESTION_SELECTION: RoleSuggestionSelection = {
  context: true,
  cv: true,
  evidence: true,
};

export const roleSuggestionFixtures: readonly RoleSuggestionFixture[] = [
  {
    id: 'EN03',
    label: 'Backend Development',
    contextId: 'EN03-JD',
    context: 'Backend development is required. API monitoring is preferred.',
    cvId: 'EN03-CV',
    cv: 'Maintained a backend service.',
    evidenceId: 'EN03-EV',
    evidence: 'Documented monitoring alerts for its API',
    initialTargetRole: 'Software Engineering',
    suggestedRole: 'Backend Engineer / Backend Development',
  },
  {
    id: 'EN09',
    label: 'New team without requirements',
    contextId: 'EN09-JD',
    context: 'We are opening a new team and will share the role requirements later.',
    cvId: 'EN09-CV',
    cv: 'Completed a staging review of a form.',
    evidenceId: null,
    evidence: null,
    initialTargetRole: 'Software Engineering',
    suggestedRole: null,
  },
];

export interface RoleSuggestionRequestSnapshot {
  fixtureId: RoleSuggestionFixture['id'];
  selection: RoleSuggestionSelection;
  revision: number;
}

export interface RoleSuggestionSessionContext {
  open: boolean;
  fixtureId: RoleSuggestionFixture['id'] | null;
  selection: RoleSuggestionSelection;
  revision: number;
  assistanceEnabled: boolean;
}

export type RoleSuggestionOutcome =
  | {
      kind: 'supported';
      suggestions: readonly RoleSuggestionItem[];
      localRoles: readonly string[];
    }
  | {
      kind: 'abstention' | 'empty' | 'failed' | 'disabled';
      reason: string;
      nextStep: string;
      localRoles: readonly string[];
    };

export function getLocalTaxonomyRoles(fixture: RoleSuggestionFixture): string[] {
  const base = emptyProfileState().profile;
  return suggestTargetRoles({
    ...base,
    experience: [fixture.cv, fixture.evidence].filter(Boolean).join('\n'),
    skills: fixture.context,
  });
}

export function canApplyRoleSuggestionResponse(
  request: RoleSuggestionRequestSnapshot,
  current: RoleSuggestionSessionContext,
): boolean {
  return (
    current.open &&
    current.assistanceEnabled &&
    current.fixtureId === request.fixtureId &&
    current.revision === request.revision &&
    current.selection.context === request.selection.context &&
    current.selection.cv === request.selection.cv &&
    current.selection.evidence === request.selection.evidence
  );
}

export function applyTargetRoleChoice(
  currentTargetRole: string,
  chosenRole: string,
  confirmed: boolean,
): string {
  const normalized = chosenRole.trim();
  return confirmed && normalized ? normalized : currentTargetRole;
}

export function evaluateRoleSuggestions(
  fixture: RoleSuggestionFixture,
  selection: RoleSuggestionSelection,
  options: { unavailable?: boolean; assistanceEnabled?: boolean } = {},
): RoleSuggestionOutcome {
  const localRoles = getLocalTaxonomyRoles(fixture);
  const assistanceEnabled = options.assistanceEnabled ?? true;

  if (!assistanceEnabled) {
    return {
      kind: 'disabled',
      reason: 'Simulated assistance is off. Showing the local taxonomy result.',
      nextStep: 'Choose a role from the local result manually, or keep the current target role.',
      localRoles,
    };
  }

  if (options.unavailable) {
    return {
      kind: 'failed',
      reason: 'The simulated suggestion became unavailable. Showing the local result without automatic retry.',
      nextStep: 'Keep the current target role or choose a deterministic option below.',
      localRoles,
    };
  }

  const sources: RoleSuggestionSource[] = [];
  if (selection.cv) {
    sources.push({ id: fixture.cvId, label: 'Synthetic resume', excerpt: fixture.cv });
  }
  if (selection.evidence && fixture.evidence && fixture.evidenceId) {
    sources.push({ id: fixture.evidenceId, label: 'Verified evidence', excerpt: fixture.evidence });
  }

  if (sources.length === 0) {
    return {
      kind: 'empty',
      reason: 'No resume or evidence excerpt was included in the minimum excerpt.',
      nextStep: 'Select at least one resume or evidence excerpt, or use the local result.',
      localRoles,
    };
  }

  if (!fixture.suggestedRole) {
    return {
      kind: 'abstention',
      reason:
        'The excerpt does not contain role requirements or enough evidence to suggest specialty or seniority without assumption.',
      nextStep:
        'Your current target role was preserved. Complete your Profile with experiences and skills or choose an option in the local result.',
      localRoles,
    };
  }

  const citedIds = sources.map((source) => source.id).join(' and ');
  return {
    kind: 'supported',
    suggestions: [
      {
        title: fixture.suggestedRole,
        rationale: `Suggestion supported literally by ${citedIds}, preserving your current target role until explicit confirmation.`,
        sources,
      },
    ],
    localRoles,
  };
}
