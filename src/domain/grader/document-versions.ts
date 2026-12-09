import type { ProfileState } from '../profile.ts';

export function availableDocumentVersions(state: ProfileState) {
  if (state.cleanupPending) return [];
  return state.evidence.length ? state.documents : state.documents.filter(document => !document.origin);
}
