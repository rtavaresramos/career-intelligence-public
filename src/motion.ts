import { cn } from '@personal-platform/ui';
import { LoaderCircle } from 'lucide-react';
import * as React from 'react';

/** CSS-only motion primitives. Timings live in styles.css; no animation dependency. */
const REDUCED = 'motion-reduce:animate-none motion-reduce:transition-none';

export const CI_ENTER = `ci-enter ${REDUCED}`;
export const CI_ENTER_1 = `ci-enter-1 ${REDUCED}`;
export const CI_ENTER_2 = `ci-enter-2 ${REDUCED}`;
export const CI_ENTER_3 = `ci-enter-3 ${REDUCED}`;
export const CI_TAP = `active:scale-[0.96] transition-transform duration-150 ease-out ${REDUCED}`;
export const CI_CROSSFADE = `ci-crossfade transition-[opacity,filter,scale] duration-300 ease-[cubic-bezier(0.2,0,0,1)] ${REDUCED}`;
export const CI_STATUS = `ci-status flex items-center gap-2 text-sm text-muted-foreground ${REDUCED}`;
export const CI_STATUS_SPINNER = 'size-4 animate-spin motion-reduce:animate-none';

const CROSSFADE_ON = [
  'group-data-[state=active]:scale-100',
  'group-data-[state=active]:opacity-100',
  'group-data-[state=active]:blur-0',
  'group-data-[state=inactive]:scale-[0.25]',
  'group-data-[state=inactive]:opacity-0',
  'group-data-[state=inactive]:blur-[4px]',
].join(' ');

const CROSSFADE_OFF = [
  'group-data-[state=active]:scale-[0.25]',
  'group-data-[state=active]:opacity-0',
  'group-data-[state=active]:blur-[4px]',
  'group-data-[state=inactive]:scale-100',
  'group-data-[state=inactive]:opacity-100',
  'group-data-[state=inactive]:blur-0',
].join(' ');

/** One-shot entrance wrapper: remount (via key) to replay, never on hover or typing. */
export function ViewEnter({ children, className = CI_ENTER }: { children: React.ReactNode; className?: string }) {
  // Freeze the entrance for this mount: data reloads must not restart the keyframe.
  const [entrance] = React.useState(() => className);
  return React.createElement('div', { className: cn('min-w-0', entrance) }, children);
}

export interface ViewEntranceState {
  route: string;
  firstLoad: boolean;
  entryRoute: string | null;
  defaultRoute: string;
}

/**
 * The entry redirect (bare URL -> onboarding default) is part of the first load,
 * so both states share one wrapper key and the 200ms entrance is not replayed.
 */
export function viewEntranceFor({ route, firstLoad, entryRoute, defaultRoute }: ViewEntranceState) {
  const entryRedirect = Boolean(entryRoute && (route === entryRoute || route === defaultRoute));
  return { key: entryRedirect ? 'entry' : route, className: firstLoad ? CI_ENTER_3 : CI_ENTER };
}

/** Only a user-driven Quadro/Tabela change animates the inner content. */
export function boardEntranceFor(loading: boolean, viewModeChanged: boolean): string {
  return !loading && viewModeChanged ? CI_ENTER : '';
}

/** Loading line with a static text cue plus an accessible busy state. */
export function CiStatus({ label }: { label: string }) {
  return React.createElement(
    'p',
    { className: CI_STATUS, role: 'status', 'aria-busy': true },
    React.createElement(LoaderCircle, { className: CI_STATUS_SPINNER, 'aria-hidden': true }),
    React.createElement('span', null, label),
  );
}

/**
 * Contextual icon swap without a motion library: both icons stay mounted, one is
 * absolutely positioned. The parent trigger supplies `group` and `data-state`.
 */
export function CrossfadeIcon({ visible, hidden }: { visible: React.ReactNode; hidden: React.ReactNode }) {
  return React.createElement(
    'span',
    { className: 'relative grid size-4 shrink-0 place-items-center' },
    React.createElement('span', {
      className: cn('absolute inset-0 grid place-items-center', CI_CROSSFADE, CROSSFADE_ON),
      'aria-hidden': true,
    }, visible),
    React.createElement('span', {
      className: cn('grid place-items-center', CI_CROSSFADE, CROSSFADE_OFF),
      'aria-hidden': true,
    }, hidden),
  );
}
