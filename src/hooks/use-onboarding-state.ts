import * as React from 'react';
import {
  evaluateOnboardingJourney,
  getRouteLockReason,
  type OnboardingJourney,
} from '../domain/onboarding-journey.ts';
import type { ProfileRepository, ProfileState } from '../domain/profile.ts';
import type { StorageRepository } from '../domain/types.ts';

interface UseOnboardingStateOptions {
  repository: StorageRepository;
  profileRepository?: ProfileRepository;
  applicationsCount: number;
  loading: boolean;
  route: string;
  entry: boolean;
}

export interface OnboardingStateResult {
  profileState: ProfileState | null;
  journey: OnboardingJourney;
  lockedRouteReason: string | null;
  syncOnboarding: (nextProfileState?: ProfileState | null) => void;
}

export function useOnboardingState({
  repository,
  profileRepository,
  applicationsCount,
  loading,
  route,
  entry,
}: UseOnboardingStateOptions): OnboardingStateResult {
  const [profileState, setProfileState] = React.useState<ProfileState | null>(null);
  React.useEffect(() => {
    if (!profileRepository) return;
    let active = true;
    profileRepository.read()
      .then((saved) => { if (active) setProfileState(saved); })
      .catch(() => undefined);
    return () => { active = false; };
  }, [profileRepository, route]);

  const journey = React.useMemo(
    () => evaluateOnboardingJourney({
      profileState,
      enabledSourcesCount: 0,
      applicationsCount,
      mode: repository.mode,
    }),
    [profileState, applicationsCount, repository.mode],
  );

  const ready = !loading;

  React.useEffect(() => {
    if (!ready || !entry || !profileRepository) return;
    if (window.location.hash !== journey.defaultRoute) {
      window.location.hash = journey.defaultRoute;
    }
  }, [ready, entry, journey.defaultRoute, profileRepository]);

  const lockedRouteReason = ready && profileRepository
    ? getRouteLockReason(route, journey)
    : null;

  const syncOnboarding = React.useCallback((nextProfileState?: ProfileState | null) => {
    if (nextProfileState !== undefined) {
      setProfileState(nextProfileState);
    } else if (profileRepository) {
      void profileRepository.read().then(setProfileState).catch(() => undefined);
    }
  }, [profileRepository]);

  return {
    profileState,
    journey,
    lockedRouteReason,
    syncOnboarding,
  };
}
