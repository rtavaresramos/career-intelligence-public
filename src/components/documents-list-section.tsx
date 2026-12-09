import { useState } from 'react';
import { Badge, Banner, Button, EmptyState, buttonVariants } from '@personal-platform/ui';
import { Check, FileText } from 'lucide-react';
import type { DocumentKind, DocumentVersion, ProfileAction, ProfileState } from '../domain/profile.ts';
import { startPreparedDownload, type DownloadFormat } from '../domain/prepared-downloads.ts';
import type { PreparedDocument } from '../domain/prepared-documents.ts';
import { CurriculumPreview } from './curriculum-preview.tsx';

const KIND_LABEL: Record<DocumentKind, string> = { cv: 'Resume', letter: 'Cover letter' };
const formatDate = new Intl.DateTimeFormat('en', { dateStyle: 'medium' });

interface DocumentsListSectionProps {
  state: ProfileState;
  busy: boolean;
  onOpenDocumentModal: (document?: DocumentVersion) => void;
  onDeleteDocument: (document: DocumentVersion) => void;
  originalPdfUrl?: (id: string) => string;
  onActivate: (action: ProfileAction, trigger?: HTMLButtonElement) => void;
}

export function DocumentsListSection({
  state, busy, onOpenDocumentModal, onDeleteDocument, originalPdfUrl, onActivate,
}: DocumentsListSectionProps) {
  const disabled = busy || state.cleanupPending;
  const [downloading, setDownloading] = useState('');
  const [downloadError, setDownloadError] = useState<{ id: string; message: string }>();

  async function download(id: string, document: PreparedDocument, format: DownloadFormat) {
    if (downloading) return;
    setDownloading(id);
    setDownloadError(undefined);
    try {
      await startPreparedDownload(document, format);
    } catch (error) {
      setDownloadError({ id, message: error instanceof Error ? error.message : 'Could not download the document.' });
    } finally {
      setDownloading('');
    }
  }
  return (
    <>
      <div>
        <Button variant="glass-accent" disabled={disabled} onClick={() => onOpenDocumentModal()}>
          Add a resume or cover letter
        </Button>
      </div>
      {state.documents.length === 0 && (
        <EmptyState title="No saved documents" description="Upload a PDF or paste the text of a resume or cover letter." />
      )}
      {state.documents.length > 0 && (
        <p className="text-sm text-muted-foreground">Your default documents are selected automatically when you prepare an application.</p>
      )}
      <ul className="grid gap-4">
        {state.documents.map((item) => {
          const active = state.activeDocuments[item.kind] === item.id;
          const draft = item.origin && state.evidence.length === 0;
          const originalUrl = item.originalPdfName ? originalPdfUrl?.(item.id) : undefined;
          const document: PreparedDocument = {
            kind: item.kind, title: item.title,
            parts: [{ text: item.text, origin: item.origin ?? item.title, referenceId: item.id }],
          };
          const date = new Date(item.updatedAt ?? item.createdAt);
          return (
            <li key={item.id} className="overflow-hidden rounded-xl border border-hairline bg-card">
              <div className="grid min-w-0 grid-cols-[3.5rem_minmax(0,1fr)] gap-3 p-4 sm:grid-cols-[6rem_minmax(0,1fr)] sm:gap-4">
                <div aria-hidden="true" className="group h-20 overflow-hidden rounded-lg border border-hairline bg-muted/40 px-1 pt-1.5 sm:h-28 sm:px-2 sm:pt-2">
                  <div className="mx-auto min-h-28 rounded bg-white p-2 text-slate-800 shadow-sm motion-safe:transition-transform motion-safe:group-hover:-translate-y-0.5">
                    <FileText className="mb-1 size-4 text-slate-600" />
                    <p className="line-clamp-7 whitespace-pre-line break-words text-[6px] leading-[1.4]">{item.text.slice(0, 420)}</p>
                  </div>
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-medium text-muted-foreground">{KIND_LABEL[item.kind]}</span>
                    {active && (
                      <Badge id={`active-version-${item.id}`} tabIndex={-1} variant="accent" className="focus-visible:ring-2 focus-visible:ring-ring">
                        <Check className="size-3" aria-hidden="true" /> Default
                      </Badge>
                    )}
                  </div>
                  <h3 className="mt-1 break-words text-base font-semibold leading-snug">{item.title}</h3>
                  {!Number.isNaN(date.getTime()) && (
                    <p className="mt-1 text-xs text-muted-foreground">
                      {item.updatedAt ? 'Updated' : 'Added'} <time dateTime={date.toISOString()}>{formatDate.format(date)}</time>
                    </p>
                  )}
                  <p className="mt-2 break-words text-xs text-muted-foreground">
                    {originalUrl ? item.originalPdfName : item.sourceKind === 'pdf'
                      ? originalPdfUrl ? 'Original PDF unavailable. Upload it again in Edit document.' : 'Text imported from PDF'
                      : 'Text document'}
                  </p>
                  {draft && <p className="mt-2 text-xs text-muted-foreground">Add an achievement in Profile to use this document by default.</p>}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 border-t border-hairline p-3">
                {originalUrl && (
                  <a
                    className={buttonVariants({ variant: 'glass', size: 'sm' })}
                    href={originalUrl} target="_blank" rel="noopener noreferrer"
                    aria-label={`Open original PDF for ${item.title} (opens in a new tab)`}
                  >
                    Open original PDF
                  </a>
                )}
                <CurriculumPreview document={document}
                  triggerLabel={item.kind === 'cv' ? 'Preview formatted resume' : 'Preview cover letter'}
                  triggerVariant="glass"
                />
                {originalUrl ? (
                  <a className={buttonVariants({ variant: 'glass', size: 'sm' })}
                    href={originalUrl} download={item.originalPdfName} aria-label={`Download original PDF for ${item.title}`}>
                    Download PDF
                  </a>
                ) : (
                  <Button variant="glass" size="sm" disabled={Boolean(downloading)}
                    optimisticStatus={downloading === item.id ? 'pending' : 'idle'}
                    onClick={() => void download(item.id, document, 'pdf')} aria-label={`Download PDF for ${item.title}`}>
                    Download PDF
                  </Button>
                )}
                <Button variant="glass" size="sm" disabled={disabled} onClick={() => onOpenDocumentModal(item)}
                  aria-label={`Edit document: ${item.title}`}>
                  Edit document
                </Button>
                {!active && !draft && (
                  <Button variant="glass" size="sm" disabled={disabled}
                    onClick={(event) => onActivate({ type: 'activate', id: item.id }, event.currentTarget)}>
                    Set as default
                  </Button>
                )}
                <Button variant="glass" size="sm" disabled={disabled} onClick={() => onDeleteDocument(item)}
                  aria-label={`Delete document: ${item.title}`}>
                  Delete
                </Button>
              </div>
              {downloadError?.id === item.id && (
                <div className="grid gap-2 p-3 pt-0">
                  <Banner variant="danger" dismissible={false}>{downloadError.message}</Banner>
                  <Button variant="glass" size="sm" className="w-fit" disabled={Boolean(downloading)}
                    onClick={() => void download(item.id, document, 'md')}>
                    Download Markdown
                  </Button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}
