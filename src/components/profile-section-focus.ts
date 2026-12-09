import type { ProfileSection } from '../domain/career-routes.ts';

export const PROFILE_SECTION_TRIGGER_ID: Record<ProfileSection, string> = {
  documentos: 'profile-trigger-documentos',
  fontes: 'profile-trigger-fontes',
};

export const PROFILE_EVIDENCE_SECTION_ID = 'profile-evidence-section';

type DocumentLookup = Pick<Document, 'getElementById' | 'defaultView'>;

export function focusProfileTarget(
  id: string,
  doc: DocumentLookup = document,
  block: ScrollLogicalPosition = 'nearest',
): boolean {
  const target = doc.getElementById(id);
  if (!target || typeof target.focus !== 'function') return false;
  target.focus();
  if (typeof target.scrollIntoView === 'function') target.scrollIntoView({ block });

  // AccordionItem uses overflow-hidden, so scrollIntoView can stop before the
  // document viewport reveals the trigger. Adjust the document scroll as well.
  const revealInDocument = () => {
    const view = doc.defaultView;
    if (!view || typeof target.getBoundingClientRect !== 'function') return;
    const rect = target.getBoundingClientRect();
    const margin = 8;
    if (rect.top < margin) view.scrollBy(0, rect.top - margin);
    else if (rect.bottom > view.innerHeight - margin) {
      view.scrollBy(0, rect.bottom - view.innerHeight + margin);
    }
  };
  revealInDocument();
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(revealInDocument);
  return true;
}

export function focusProfileSection(section: ProfileSection, doc: DocumentLookup = document): boolean {
  return focusProfileTarget(PROFILE_SECTION_TRIGGER_ID[section], doc);
}

export function focusEvidenceSection(doc: DocumentLookup = document): boolean {
  return focusProfileTarget(PROFILE_EVIDENCE_SECTION_ID, doc, 'start');
}
