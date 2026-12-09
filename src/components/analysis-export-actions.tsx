import * as React from 'react';
import { Button } from '@personal-platform/ui';
import { buildExportFilename, formatAuditExportJson, formatAuditExportMarkdown } from '../domain/grader/export-report.ts';
import type { GraderReport } from '../domain/grader/schema.ts';

function triggerDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export function AnalysisExportActions({ report, company, role }: {
  report: GraderReport;
  company?: string;
  role?: string;
}) {
  const [status, setStatus] = React.useState('');

  function exportAs(format: 'md' | 'json') {
    const exportedAt = new Date().toISOString();
    const options = { company, role, exportedAt };
    const content = format === 'md'
      ? formatAuditExportMarkdown(report, options)
      : formatAuditExportJson(report, options);
    const filename = buildExportFilename(format, options);
    const mime = format === 'md' ? 'text/markdown;charset=utf-8' : 'application/json;charset=utf-8';
    triggerDownload(filename, content, mime);
    setStatus(format === 'md' ? 'Report downloaded as Markdown.' : 'Report downloaded as JSON.');
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button type="button" variant="glass" onClick={() => exportAs('md')}>Download as Markdown</Button>
      <Button type="button" variant="glass" onClick={() => exportAs('json')}>Download as JSON</Button>
      {status && <p role="status" className="text-sm">{status}</p>}
    </div>
  );
}
