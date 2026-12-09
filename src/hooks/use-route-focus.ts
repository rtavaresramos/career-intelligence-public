import * as React from 'react';

const MAIN_TARGET = 'main-content';

export function focusRouteMain(doc: Document = document): string | null {
  const target = doc.getElementById(MAIN_TARGET);
  if (!target) return null;
  target.focus({ preventScroll: true });
  return MAIN_TARGET;
}

export function useRouteFocus(route: string, enabled = true) {
  const previousRoute = React.useRef(route);

  React.useEffect(() => {
    if (!enabled || previousRoute.current === route) return;
    previousRoute.current = route;
    focusRouteMain();
  }, [route, enabled]);
}
