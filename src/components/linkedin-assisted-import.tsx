import { Button } from '@personal-platform/ui';
import {
  Modal,
  ModalBody,
  ModalClose,
  ModalContent,
  ModalDescription,
  ModalFooter,
  ModalHeader,
  ModalTitle,
  ModalTrigger,
} from '@personal-platform/ui';
import * as React from 'react';
import { CI_TAP } from '../motion.ts';

export const LINKEDIN_ASSISTED_IMPORT_TERMS = {
  termsUrl: 'https://www.linkedin.com/legal/user-agreement',
  termsReviewedOn: '2026-12-01',
  classification: 'Automated (Techmap) — assisted capture available',
} as const;

const COMMANDS = [
  'npm install --no-save playwright',
  'node scripts/linkedin-assisted-import.mjs --keywords "Vue Frontend" --location Berlin --max 5',
];

export function LinkedinAssistedImport() {
  const [open, setOpen] = React.useState(false);

  return (
    <Modal open={open} onOpenChange={setOpen}>
      <ModalTrigger asChild>
        <Button type="button" variant="glass" className={CI_TAP}>
          Import from LinkedIn
        </Button>
      </ModalTrigger>
      <ModalContent className="max-w-2xl">
        <ModalHeader>
          <ModalTitle>Import from LinkedIn (assisted capture)</ModalTitle>
          <ModalDescription>
            Opens a visible Chrome window with your local profile. Sign in once, then use search and the visible listings to save jobs in To review.
          </ModalDescription>
        </ModalHeader>
        <ModalBody className="space-y-3 text-sm">
          <p>
            This is a manual, assisted workflow. It uses only visible listings and keeps credentials out of the repository. LinkedIn terms reviewed on December 1, 2026 ({LINKEDIN_ASSISTED_IMPORT_TERMS.termsUrl}, section 8.2, items 2 and 13).
          </p>
          <div className="space-y-2">
            <p className="font-medium">Commands</p>
            <pre className="overflow-x-auto rounded-md border border-hairline bg-muted/40 p-3 text-xs">
              <code>{COMMANDS.join('\n')}</code>
            </pre>
            <p className="text-muted-foreground">
              Use <code>--dry-run</code> to list what would be saved. Optional variables:
              <code> CI_BFF_URL</code> and <code> CI_LINKEDIN_PROFILE</code>. Keep the local BFF running.
            </p>
          </div>
          <p>
            Imported jobs appear in To review with <code>assistedCapture: true</code>.
            Recorded terms: termsUrl={LINKEDIN_ASSISTED_IMPORT_TERMS.termsUrl},
            termsReviewedOn={LINKEDIN_ASSISTED_IMPORT_TERMS.termsReviewedOn}.
          </p>
        </ModalBody>
        <ModalFooter>
          <ModalClose asChild>
            <Button type="button" variant="glass" className={CI_TAP}>
              Close
            </Button>
          </ModalClose>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}

export const LinkedInAssistedImport = LinkedinAssistedImport;
export const LinkedinImport = LinkedinAssistedImport;
export const LinkedinAssistedImportButton = LinkedinAssistedImport;
export default LinkedinAssistedImport;