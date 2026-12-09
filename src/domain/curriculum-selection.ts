import { availableDocumentVersions } from './grader/document-versions.ts';
import type { ProfileState } from './profile.ts';

export const noneSelection = '__none__';
export const pasted = 'paste';
export const pdfSelection = 'pdf';

export function initialCvSelection(): string {
  return pasted;
}

export function cvFromLibrary(state: ProfileState, explicitlyChanged: boolean): string | undefined {
  if (explicitlyChanged) return undefined;
  const active = availableDocumentVersions(state).find(
    document => document.kind === 'cv' && document.id === state.activeDocuments.cv,
  );
  return active?.id;
}

// Radix Select emits a synthetic empty change when the controlled value moves
// to an option that is not registered in the hidden native select yet. It is
// not a person choosing “Não incluir”, so it must not update the form.
export function selectedValue(next: string): string | undefined {
  if (!next) return undefined;
  return next === noneSelection ? '' : next;
}
