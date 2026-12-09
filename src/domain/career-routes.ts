export const OVERVIEW_ROUTE = '#/visao-geral';
export const BOARD_ROUTE = '#/';
export const ROADMAP_ROUTE = '#/roadmap';
export const LEARNING_ROUTE = '#/learning';
export const PROFILE_ROUTE = '#/perfil';
export const SOURCES_ROUTE = '#/sources';
export const GRADER_ROUTE = '#/grader';

export type CareerTab = 'overview' | 'applications' | 'roadmap' | 'learning' | 'profile' | 'sources';
export type ProfileSection = 'documentos' | 'fontes';

export const NAV_HREFS: Record<CareerTab, string> = {
  overview: OVERVIEW_ROUTE,
  applications: BOARD_ROUTE,
  roadmap: ROADMAP_ROUTE,
  learning: LEARNING_ROUTE,
  profile: PROFILE_ROUTE,
  sources: SOURCES_ROUTE,
};

const LEGACY_PROFILE_ROUTES: Record<string, ProfileSection> = {
  '#/documentos': 'documentos',
  '#/fontes': 'fontes',
};

const LEGACY_NOTICES: Record<ProfileSection, string> = {
  documentos: 'Legacy route redirected to Profile · Documents.',
  fontes: 'Legacy route redirected to Profile · Job sources.',
};

function pathOf(route: string): string {
  return route.split('?')[0] ?? '';
}

export function profileSectionForRoute(route: string): ProfileSection | null {
  const path = pathOf(route);
  if (path in LEGACY_PROFILE_ROUTES) return LEGACY_PROFILE_ROUTES[path];
  if (path !== PROFILE_ROUTE) return null;
  const query = route.slice(route.indexOf('?') + 1);
  if (!route.includes('?')) return null;
  const section = new URLSearchParams(query).get('secao');
  return section === 'documentos' || section === 'fontes' ? section : null;
}

export function profileSectionHref(section: ProfileSection): string {
  return `${PROFILE_ROUTE}?secao=${section}`;
}

export function aliasRedirectForRoute(route: string): { to: string; notice: string } | null {
  const section = LEGACY_PROFILE_ROUTES[pathOf(route)];
  if (section === 'fontes' || (isProfileRoute(route) && profileSectionForRoute(route) === 'fontes')) {
    return { to: SOURCES_ROUTE, notice: 'Job sources moved to Sources.' };
  }
  if (!section) return null;
  return { to: profileSectionHref(section), notice: LEGACY_NOTICES[section] };
}

export function tabForRoute(route: string): CareerTab | null {
  const path = pathOf(route);
  if (path === OVERVIEW_ROUTE) return 'overview';
  if (path === ROADMAP_ROUTE) return 'roadmap';
  if (path === LEARNING_ROUTE) return 'learning';
  if (path === SOURCES_ROUTE) return 'sources';
  if (path === GRADER_ROUTE) return null;
  if (path === PROFILE_ROUTE || profileSectionForRoute(route)) return 'profile';
  if (path === BOARD_ROUTE || path === '#/index.html' || path === '#/demo.html' || path.startsWith('#/vagas/')) {
    return 'applications';
  }
  return null;
}

export function navHrefForRoute(route: string): string | null {
  const tab = tabForRoute(route);
  return tab ? NAV_HREFS[tab] : null;
}

export function isProfileRoute(route: string): boolean {
  return pathOf(route) === PROFILE_ROUTE;
}

export function readRoute(): { route: string; entry: boolean } {
  const hash = window.location.hash;
  return { route: hash || `#${window.location.pathname}`, entry: !hash };
}

export function replaceRoute(target: string): void {
  const { pathname, search } = window.location;
  window.history.replaceState(window.history.state, '', `${pathname}${search}${target}`);
}
