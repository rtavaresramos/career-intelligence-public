import {
  Button, Modal, ModalBody, ModalContent, ModalDescription, ModalHeader, ModalTitle, ModalTrigger,
} from '@personal-platform/ui';
import { buildLetterLayout, buildResumeLayout } from '../domain/curriculum-layout.ts';
import { preparedText, type PreparedDocument } from '../domain/prepared-documents.ts';
import { CurriculumPreviewContent } from './curriculum-preview-content.ts';

export function CurriculumPreview({ document, triggerLabel, triggerVariant = "ghost" }: {
  document: PreparedDocument;
  triggerLabel?: string;
  triggerVariant?: "ghost" | "glass";
}) {
  const text = preparedText(document);
  const isResume = document.kind === 'cv';
  const layout = isResume ? buildResumeLayout(text) : buildLetterLayout(text);
  const label = triggerLabel ?? 'View A4 preview';
  return (
    <Modal>
      <ModalTrigger asChild>
        <Button variant={triggerVariant} size="sm" aria-label={`${label} for ${document.title}`}>{label}</Button>
      </ModalTrigger>
      <ModalContent className="sm:max-w-4xl">
        <ModalHeader>
          <ModalTitle>{isResume ? 'Resume preview' : 'Cover letter preview'}</ModalTitle>
          <ModalDescription>
            {document.title} · Same layout as the downloaded PDF.
          </ModalDescription>
        </ModalHeader>
        <ModalBody
          role="region"
          aria-label={isResume ? `Resume preview reading area for ${document.title}` : `Cover letter preview reading area for ${document.title}`}
          tabIndex={0}
          className="max-h-[min(70dvh,52rem)] rounded-xl border border-hairline bg-muted p-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <CurriculumPreviewContent layout={layout} documentLabel={isResume ? 'resume' : 'cover letter'} />
        </ModalBody>
      </ModalContent>
    </Modal>
  );
}
