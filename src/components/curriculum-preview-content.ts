import * as React from 'react';
import { CV_LAYOUT, type ResumeLayout } from '../domain/curriculum-layout.ts';
import { paginateCv, type CvRun, type CvRuleOp } from '../domain/pdf/cv-pagination.ts';

const el = React.createElement;
const px = (points: number) => `${(points * 4) / 3}px`;
const top = (y: number, size: number) => px(CV_LAYOUT.pageHeight - y - size);

function boxStyle(run: CvRun, extra: React.CSSProperties = {}): React.CSSProperties {
  const align = run.align === 'center' ? 'center' : undefined;
  return {
    position: 'absolute',
    top: top(run.y, run.size),
    left: px(align || run.align === 'right' ? CV_LAYOUT.margin : run.x),
    right: align || run.align === 'right' ? px(CV_LAYOUT.margin) : undefined,
    fontSize: px(run.size),
    lineHeight: CV_LAYOUT.lineHeight,
    whiteSpace: 'pre-line',
    textAlign: align ?? (run.align === 'right' ? 'right' : 'left'),
    ...extra,
  };
}

function runView(run: CvRun, index: number): React.ReactElement {
  const style = boxStyle(run);
  if (run.spans) {
    return el('span', { key: index, style: { ...style, whiteSpace: 'pre' } },
      run.spans.map((span, part) => span.bold ? el('strong', { key: part }, span.text) : span.text));
  }
  if (run.kind === 'bullet') {
    return el('div', { key: index, className: 'contents' },
      run.bullet && el('span', { style: { ...style, left: px(CV_LAYOUT.margin + 2), right: undefined } }, '•'),
      el('span', { style }, run.text));
  }
  if (run.kind === 'name') {
    return el('h2', { key: index, style: { ...style, fontWeight: 600 } }, run.text);
  }
  if (run.kind === 'heading') {
    return el('h3', { key: index, style: { ...style, fontWeight: 600 } }, run.text);
  }
  if (run.kind === 'entry-title' || run.kind === 'stack-label' || run.kind === 'field-label') {
    return el('strong', { key: index, style }, run.text);
  }
  if (run.font === 'italic') {
    return el('em', { key: index, style }, run.text);
  }
  return el('span', { key: index, style }, run.text);
}

function ruleView(rule: CvRuleOp, index: number): React.ReactElement {
  return el('div', {
    key: `rule-${index}`,
    style: {
      position: 'absolute', left: px(CV_LAYOUT.margin), right: px(CV_LAYOUT.margin),
      top: px(CV_LAYOUT.pageHeight - rule.y), height: px(CV_LAYOUT.ruleWidth),
      backgroundColor: 'rgb(140 140 140)',
    },
  });
}

export function CurriculumPreviewContent({ layout, documentLabel = 'resume' }: { layout: ResumeLayout; documentLabel?: string }): React.ReactElement {
  const { pageCount, runs, ops } = paginateCv(layout);
  const pages = Array.from({ length: pageCount }, (_, index) => {
    const pageNumber = index + 1;
    return el(React.Fragment, { key: pageNumber },
      pageCount > 1 && el('p', {
        className: 'text-center text-xs font-medium uppercase tracking-widest text-neutral-500',
      }, `Page ${pageNumber} of ${pageCount}`),
      el('section', {
        'aria-label': pageCount > 1 ? `Page ${pageNumber} of ${pageCount}` : undefined,
        className: 'relative mx-auto w-full max-w-[794px] shrink-0 overflow-hidden bg-white text-neutral-900 shadow-sm',
        style: { aspectRatio: '210 / 297', fontFamily: 'Arial, Helvetica, sans-serif' },
      },
      runs.filter(run => run.page === pageNumber).map(runView),
      ops.filter((op): op is CvRuleOp => op.kind === 'rule' && op.page === pageNumber).map(ruleView)));
  });
  return el('article', {
    role: 'region',
    'aria-label': `A4 preview of ${documentLabel}`,
    className: 'mx-auto flex w-full flex-col items-center gap-5',
  }, ...pages);
}
