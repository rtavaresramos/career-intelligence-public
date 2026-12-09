import { formatProfilePreferences } from './profile-preferences.ts';
import type { ProfileState } from './profile.ts';
import type { ApplicationMode } from './types.ts';

export type OnboardingStepId = 'profile' | 'documents' | 'applications';
export type OnboardingStepStatus = 'completed' | 'available' | 'locked';

export interface OnboardingMissingItem {
  id: 'targetRole' | 'preferences' | 'background' | 'evidence' | 'document';
  label: string;
  weight: number;
  action: 'profile' | 'evidence' | 'document';
}

export interface OnboardingStep {
  id: OnboardingStepId;
  label: string;
  status: OnboardingStepStatus;
  href: string;
}

export interface OnboardingUnlocks {
  documents: boolean;
  grader: boolean;
  sources: boolean;
  applications: boolean;
}

export interface OnboardingLockReasons {
  documents: string;
  grader: string;
  sources: string;
  applications: string;
}

export interface OnboardingJourneyInput {
  profileState?: ProfileState | null;
  enabledSourcesCount: number;
  applicationsCount: number;
  mode: ApplicationMode;
}

export interface OnboardingJourney {
  percent: number;
  missingItems: OnboardingMissingItem[];
  steps: OnboardingStep[];
  unlocks: OnboardingUnlocks;
  lockReasons: OnboardingLockReasons;
  defaultRoute: '#/perfil' | '#/' | '#/visao-geral';
}

export const LOCK_REASONS: OnboardingLockReasons = {
  documents: 'Add a target role and at least one profile detail to unlock Documents.',
  grader: 'Save at least one document to unlock Resume analysis.',
  sources: 'Sources are available.',
  applications: 'Applications are available.',
};

export function countEnabledSources(
  preferences: Record<string, boolean> | undefined | null,
  sourceIds: readonly string[],
): number {
  if (!preferences || Object.keys(preferences).length === 0) return 0;
  return sourceIds.filter((id) => preferences[id] ?? true).length;
}

export function evaluateOnboardingJourney(input: OnboardingJourneyInput): OnboardingJourney {
  const profile = input.profileState?.profile;
  const evidence = input.profileState?.evidence ?? [];
  const documents = input.profileState?.documents ?? [];

  const hasTargetRole = Boolean(profile?.targetRole?.trim());
  const hasPreferences = Boolean(profile && formatProfilePreferences(profile).trim());
  const hasBackground = Boolean(
    profile?.experience?.trim() || profile?.education?.trim() || profile?.skills?.trim(),
  );
  const hasEvidence = evidence.length > 0;
  const hasDocuments = documents.length > 0;

  const criteria: Array<OnboardingMissingItem & { done: boolean }> = [
    { id: 'targetRole', label: 'Add a target role', weight: 25, action: 'profile', done: hasTargetRole },
    { id: 'preferences', label: 'Set a salary range or work arrangement', weight: 15, action: 'profile', done: hasPreferences },
    { id: 'background', label: 'Add experience, education, or skills', weight: 25, action: 'profile', done: hasBackground },
    { id: 'evidence', label: 'Add at least one achievement or deliverable', weight: 20, action: 'evidence', done: hasEvidence },
    { id: 'document', label: 'Save at least one resume or cover letter', weight: 15, action: 'document', done: hasDocuments },
  ];

  const percent = criteria.reduce((sum, item) => sum + (item.done ? item.weight : 0), 0);
  const missingItems: OnboardingMissingItem[] = criteria
    .filter((item) => !item.done)
    .map(({ id, label, weight, action }) => ({ id, label, weight, action }));

  const isDemo = input.mode === 'demo';
  const profileReady = hasTargetRole && (hasBackground || hasPreferences || hasEvidence);
  const documentsReady = hasDocuments;

  const unlocks: OnboardingUnlocks = {
    documents: isDemo || profileReady || hasDocuments,
    grader: isDemo || documentsReady,
    sources: true,
    applications: true,
  };

  const steps: OnboardingStep[] = [
    { id: 'profile', label: 'Profile', status: profileReady ? 'completed' : 'available', href: '#/perfil' },
    { id: 'documents', label: 'Documents', status: hasDocuments ? 'completed' : unlocks.documents ? 'available' : 'locked', href: '#/perfil?secao=documentos' },
    { id: 'applications', label: 'Applications', status: input.applicationsCount > 0 ? 'completed' : 'available', href: '#/' },
  ];

  const defaultRoute = '#/visao-geral';
  return { percent, missingItems, steps, unlocks, lockReasons: LOCK_REASONS, defaultRoute };
}

export function getRouteLockReason(route: string, journey: OnboardingJourney): string | null {
  const path = route.split('?')[0];
  if (path === '#/visao-geral' || path === '' || path === '#/' || path === '#/index.html' || path === '#/demo.html') {
    return journey.unlocks.applications ? null : journey.lockReasons.applications;
  }
  if (path === '#/documentos') {
    return journey.unlocks.documents ? null : journey.lockReasons.documents;
  }
  if (path === '#/grader') return journey.unlocks.grader ? null : journey.lockReasons.grader;
  if (path === '#/fontes' || path === '#/sources') {
    return journey.unlocks.sources ? null : journey.lockReasons.sources;
  }
  return null;
}
