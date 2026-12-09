import {
  Input,
  MultiStepModal,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Textarea,
} from '@personal-platform/ui';
import { useRef, useState } from 'react';
import { PDF_LIMITS, type PdfExtractorPort } from '../domain/pdf/contract.ts';
import type { DocumentKind, DocumentVersion } from '../domain/profile.ts';
import { PdfField } from './pdf-field.tsx';

export interface DocumentModalProps {
  document?: DocumentVersion;
  keepsOriginal: boolean;
  busy: boolean;
  error: string;
  pdfExtractor?: PdfExtractorPort;
  onClose: () => void;
  onCloseAutoFocus: (event: Event) => void;
  onSave: (payload: {
    kind: DocumentKind;
    title: string;
    text: string;
    sourceKind?: 'pdf';
    file?: File;
  }) => Promise<void>;
}

export function DocumentModal({
  document,
  keepsOriginal,
  busy,
  error,
  pdfExtractor,
  onClose,
  onCloseAutoFocus,
  onSave,
}: DocumentModalProps) {
  const [kind, setKind] = useState<DocumentKind>(document?.kind ?? 'cv');
  const [title, setTitle] = useState(document?.title ?? '');
  const [text, setText] = useState(document?.text ?? '');
  const [file, setFile] = useState<File>();
  const [scanned, setScanned] = useState(false);
  const draftBeforeUpload = useRef<{ title: string; text: string }>(null);
  const [pdfBusy, setPdfBusy] = useState(false);

  const dirty = Boolean(title !== (document?.title ?? '') || text !== (document?.text ?? '') || file);
  const fromPdf = Boolean(file || document?.sourceKind === 'pdf');

  return (
    <MultiStepModal
      open
      onCloseAutoFocus={onCloseAutoFocus}
      onOpenChange={(open) => { if (!open) onClose(); }}
      title={document ? "Edit document" : "Add a document"}
      primaryLabel={document ? "Save changes" : "Save document"}
      onPrimary={() => void onSave({ kind, title, text, sourceKind: fromPdf ? 'pdf' : undefined, file })}
      primaryDisabled={pdfBusy || !dirty || !title.trim() || !text.trim()}
      dirty={dirty}
      busy={busy}
      error={error}
    >
      <div className="grid gap-4 pb-2">
        {!document && <div className="grid gap-1.5">
          <label id="doc-kind-label" htmlFor="doc-kind-trigger" className="text-sm font-medium text-foreground">
            Document type
          </label>
          <Select value={kind} disabled={busy} onValueChange={(value) => setKind(value as DocumentKind)}>
            <SelectTrigger id="doc-kind-trigger" aria-labelledby="doc-kind-label">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="cv">Resume</SelectItem>
              <SelectItem value="letter">Cover letter</SelectItem>
            </SelectContent>
          </Select>
        </div>}
        <label className="grid gap-1.5 text-sm font-medium text-foreground">
          Document name
          <Input disabled={busy} value={title} onChange={(event) => setTitle(event.target.value)} maxLength={160} />
        </label>
        {pdfExtractor && (
          <PdfField
            extractor={pdfExtractor}
            label={document ? "Replace with a PDF" : "Upload a PDF"}
            keepsOriginal={keepsOriginal}
            allowScanned={keepsOriginal}
            disabled={busy}
            onBusyChange={setPdfBusy}
            onExtract={(result, selectedFile) => {
              if (!result || !selectedFile || (result.status === 'scanned' && !keepsOriginal)) return;
              draftBeforeUpload.current ??= { title, text };
              setFile(selectedFile);
              setScanned(result.status === 'scanned');
              setText(result.text);
              if (!title.trim()) setTitle(selectedFile.name.replace(/\.pdf$/i, '').slice(0, 160));
            }}
            onRemove={() => {
              const draft = draftBeforeUpload.current;
              if (draft) {
                setText(draft.text);
                setTitle(draft.title);
                draftBeforeUpload.current = null;
              }
              setFile(undefined);
              setScanned(false);
            }}
          />
        )}
        {scanned && (
          <p role="status" className="text-sm text-muted-foreground">This PDF has no selectable text. Enter the document text below to save it with the original.</p>
        )}
        <label className="grid gap-1.5 text-sm font-medium text-foreground">
          Text used for applications
          <span className="text-xs font-normal text-muted-foreground">Edit contact details or wording here. Uploading a replacement PDF fills this field with the new file’s text.</span>
          <Textarea
            className="min-h-48"
            disabled={busy || pdfBusy}
            value={text}
            onChange={(event) => setText(event.target.value)}
            maxLength={fromPdf ? PDF_LIMITS.characters : 50_000}
            rows={8}
          />
        </label>
      </div>
    </MultiStepModal>
  );
}
