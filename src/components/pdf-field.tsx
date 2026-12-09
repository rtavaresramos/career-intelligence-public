import { Dropzone, FileItemRow, type UploadFileItem } from '@personal-platform/ui';
import { useEffect, useId, useRef, useState } from 'react';
import type { OriginalPdfUpload } from '../domain/profile.ts';
import { PDF_ERRORS, type PdfErrorCode, type PdfExtraction, type PdfExtractorPort } from '../domain/pdf/contract.ts';

interface PdfFieldProps {
  extractor: PdfExtractorPort;
  label: string;
  onExtract: (result: PdfExtraction | null, file?: File) => void;
  keepsOriginal?: boolean;
  allowScanned?: boolean;
  onRemove?: () => void;
  onBusyChange?: (busy: boolean) => void;
  disabled?: boolean;
  scannedMessage?: string;
}

export function PdfField({ extractor, label, onExtract, onBusyChange, disabled, scannedMessage, keepsOriginal, allowScanned, onRemove }: PdfFieldProps) {
  const id = useId();
  const [item, setItem] = useState<UploadFileItem>();
  const request = useRef(0);
  const pending = useRef(false);
  const onBusy = useRef(onBusyChange);
  const focusBox = useRef<HTMLDivElement>(null);

  useEffect(() => { onBusy.current = onBusyChange; }, [onBusyChange]);
  useEffect(() => () => {
    request.current++;
    if (pending.current) onBusy.current?.(false);
  }, []);

  async function extract(file: File) {
    const current = ++request.current;
    pending.current = true;
    onBusy.current?.(true);
    onExtract(null);
    setItem({ id, file, status: 'uploading', progress: 0 });
    try {
      const result = await extractor.extract(file);
      if (request.current !== current) return;
      const needsText = result.status === 'scanned' && !allowScanned;
      setItem({
        id, file, progress: 100, status: needsText ? 'error' : 'success',
        errorMessage: needsText ? scannedMessage ?? 'We did not find text in this PDF. The job description was kept. Paste the document text to analyze again.' : undefined,
      });
      onExtract(result, file);
    } catch (error) {
      if (request.current !== current) return;
      const code = error instanceof Error && 'code' in error && Object.hasOwn(PDF_ERRORS, String(error.code)) ? error.code as PdfErrorCode : 'PDF_INVALID';
      setItem({ id, file, status: 'error', progress: 0, errorMessage: PDF_ERRORS[code] });
    } finally {
      if (request.current === current) {
        pending.current = false;
        onBusy.current?.(false);
      }
    }
  }

  return (
    <div ref={focusBox} className="grid gap-2" role="group" aria-label={label}>
      <Dropzone
        title={label}
        description={keepsOriginal ? "PDF up to 10 MB and 20 pages. The original is saved with the document." : "PDF up to 10 MB and 20 pages. Only the text is saved."}
        accept=".pdf,application/pdf"
        maxFiles={1}
        disabled={disabled || item?.status === 'uploading'}
        onFilesDropped={files => { if (files[0]) void extract(files[0]); }}
      />
      {item && <FileItemRow item={item}
        onRetry={item.status === 'error' ? () => { if (!disabled) void extract(item.file); } : undefined}
        onRemove={() => {
          request.current++;
          if (pending.current) onBusy.current?.(false);
          pending.current = false;
          setItem(undefined);
          if (onRemove) onRemove();
          else onExtract(null);
          requestAnimationFrame(() => focusBox.current?.querySelector<HTMLElement>('[role="button"]')?.focus());
        }}
      />}
    </div>
  );
}


export function readOriginalPdf(file: File): Promise<OriginalPdfUpload> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.addEventListener('load', () => {
      const base64 = String(reader.result).split(',')[1];
      if (base64) resolve({ name: file.name, base64 });
      else reject(new Error('Could not read the PDF. Select it again.'));
    }, { once: true });
    reader.addEventListener('error', () => reject(new Error('Could not read the PDF. Select it again.')), { once: true });
    reader.readAsDataURL(file);
  });
}
