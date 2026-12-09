import { Modal, ModalBody, ModalContent, ModalDescription, ModalHeader, ModalTitle } from '@personal-platform/ui';
import { AnalysisResult, type AnalysisResultProps } from './analysis-result.tsx';

export function AnalysisResultModal({
  open, onOpenChange, role, company, headingRef, ...resultProps
}: AnalysisResultProps & {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Modal open={open} onOpenChange={onOpenChange}>
      <ModalContent
        className="max-h-[min(92dvh,1100px)] sm:max-w-5xl lg:max-w-7xl xl:max-w-[min(1440px,96vw)]"
        aria-label="Analysis result"
        onOpenAutoFocus={(event) => {
          if (!headingRef?.current) return;
          event.preventDefault();
          headingRef.current.focus();
        }}
      >
        <ModalHeader>
          <ModalTitle ref={headingRef} tabIndex={-1}>Analysis result</ModalTitle>
          <ModalDescription>
            {role ? `${role}${company ? ` · ${company}` : ''}` : 'See how your documents compare with the job.'}
          </ModalDescription>
        </ModalHeader>
        <ModalBody>
          <AnalysisResult role={role} company={company} headingRef={headingRef} hideHeading {...resultProps} />
        </ModalBody>
      </ModalContent>
    </Modal>
  );
}
