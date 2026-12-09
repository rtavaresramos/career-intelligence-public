import { cn, segmentedControlListVariants, segmentedControlTriggerVariants } from '@personal-platform/ui';
import { Lock } from 'lucide-react';
import type {
  OnboardingLockReasons,
  OnboardingUnlocks,
} from '../domain/onboarding-journey.ts';
import {
  BOARD_ROUTE,
  LEARNING_ROUTE,
  OVERVIEW_ROUTE,
  PROFILE_ROUTE,
  ROADMAP_ROUTE,
  SOURCES_ROUTE,
} from '../domain/career-routes.ts';
import { CI_ENTER_2, CI_TAP } from '../motion.ts';

interface CareerNavigationProps {
  route: string | null;
  hasProfile: boolean;
  unlocks?: OnboardingUnlocks;
  lockReasons?: OnboardingLockReasons;
  onLockedActivation?: (reason: string) => void;
}

const DEFAULT_UNLOCKS: OnboardingUnlocks = {
  documents: true,
  grader: true,
  sources: true,
  applications: true,
};

const ACTIVE_INDICATOR = 'data-[state=active]:underline data-[state=active]:underline-offset-4 data-[state=active]:decoration-2';

export function CareerNavigation({
  route,
  hasProfile,
  unlocks = DEFAULT_UNLOCKS,
  lockReasons,
  onLockedActivation,
}: CareerNavigationProps) {
  const triggerClass = cn(
    segmentedControlTriggerVariants({ variant: 'default', size: 'default' }),
    ACTIVE_INDICATOR,
    CI_TAP,
  );
  const navigation = [
    {
      href: OVERVIEW_ROUTE,
      label: 'Overview',
      visible: true,
      unlocked: unlocks.applications,
      lockReason: lockReasons?.applications,
    },
    {
      href: BOARD_ROUTE,
      label: 'Applications',
      visible: true,
      unlocked: unlocks.applications,
      lockReason: lockReasons?.applications,
    },
    {
      href: SOURCES_ROUTE,
      label: 'Sources',
      visible: true,
      unlocked: unlocks.sources,
      lockReason: lockReasons?.sources,
    },
    {
      href: ROADMAP_ROUTE,
      label: 'Roadmap',
      visible: true,
      unlocked: true,
      lockReason: undefined,
    },
    {
      href: LEARNING_ROUTE,
      label: 'Learning',
      visible: true,
      unlocked: true,
      lockReason: undefined,
    },
    {
      href: PROFILE_ROUTE,
      label: 'Profile',
      visible: hasProfile,
      unlocked: true,
      lockReason: undefined,
    },
  ];

  return (
    <nav
      aria-label="Main navigation"
      className={cn(segmentedControlListVariants({ variant: 'default', size: 'default' }), CI_ENTER_2)}
    >
      {navigation.filter((item) => item.visible).map(({ href, label, unlocked, lockReason }) => {
        const state = route === href ? 'active' : 'inactive';
        const reasonId = `nav-lock-${href.replace(/[^a-z]/gi, '')}`;
        const reason = lockReason ?? 'This section is locked.';
        return unlocked ? (
          <a
            key={href}
            href={href}
            data-state={state}
            aria-current={state === 'active' ? 'page' : undefined}
            className={triggerClass}
          >
            {label}
          </a>
        ) : (
          <span
            key={href}
            role="link"
            tabIndex={0}
            aria-disabled="true"
            aria-describedby={reasonId}
            title={reason}
            className={cn(triggerClass, 'gap-1.5 opacity-45 cursor-not-allowed select-none')}
            onClick={() => onLockedActivation?.(reason)}
            onKeyDown={(event) => {
              if (event.key !== 'Enter' && event.key !== ' ') return;
              event.preventDefault();
              onLockedActivation?.(reason);
            }}
          >
            <Lock className="size-3.5 shrink-0" aria-hidden="true" />
            {label}
            <span className="text-[10px] font-normal">Locked</span>
            <span id={reasonId} className="sr-only">{reason}</span>
          </span>
        );
      })}
    </nav>
  );
}
