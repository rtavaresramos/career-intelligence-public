import {
  CV_LAYOUT, isCareerSection, isSummarySection, sectionLabel, type ResumeItem, type ResumeLayout, type ResumeSection,
} from '../curriculum-layout.ts';
import { parseEmphasis, type EmphasisSpan } from '../letter-emphasis.ts';
import { wrapLines } from './drawing.ts';
import { pdfTextWidth, type CvFont } from './font-metrics.ts';

export type { CvFont } from './font-metrics.ts';

export type CvRunKind = 'name' | 'contact' | 'heading' | 'entry-title' | 'entry-meta'
  | 'subtitle' | 'subtitle-meta' | 'bullet' | 'stack-label' | 'stack-value'
  | 'paragraph' | 'field-label' | 'field-value';

export interface CvTextOp {
  kind: 'text';
  page: number;
  x: number;
  y: number;
  size: number;
  font: CvFont;
  text: string;
  bullet: boolean;
}
export interface CvRuleOp { kind: 'rule'; page: number; y: number }
export type CvDrawOp = CvTextOp | CvRuleOp;

export interface CvRun {
  kind: CvRunKind;
  text: string;
  page: number;
  x: number;
  y: number;
  size: number;
  font: CvFont;
  align?: 'center' | 'right';
  spans?: EmphasisSpan[];
  bullet: boolean;
}

export interface CvPagination {
  pageCount: number;
  ops: CvDrawOp[];
  runs: CvRun[];
}

type CvMeasure = (font: CvFont, value: string, size: number) => number;

interface TextOptions {
  size?: number;
  font?: CvFont;
  align?: 'center' | 'right';
  x?: number;
  gapBefore?: number;
  gapAfter?: number;
  minLines?: number;
  kind: CvRunKind;
  bullet?: boolean;
}

interface RowOptions {
  size?: number;
  font?: CvFont;
  gapBefore?: number;
  gapAfter?: number;
  leftKind: CvRunKind;
  rightKind?: CvRunKind;
}

interface Segment { page: number; lines: string[]; y: number; x: number; starts: boolean }

// Single source of page geometry: the PDF draws these ops, the preview renders
// the matching runs. Both consume the same wrapping, cursor and page breaks.
export function selectResumeLayout(layout: ResumeLayout, measure: CvMeasure = pdfTextWidth): ResumeLayout {
  if (paginateSections(layout, measure).pageCount === 1) return layout;

  const summary = layout.sections.filter(section => isSummarySection(section.heading));
  const career = layout.sections.filter(section => isCareerSection(section.heading));
  if (!career.length) return layout;
  const other = layout.sections.filter(
    section => !isSummarySection(section.heading) && !isCareerSection(section.heading),
  );
  const leadSections = [...summary, ...career];
  const careerFirst = { ...layout, sections: leadSections };
  if (paginateSections(careerFirst, measure).pageCount === 1) {
    return { ...layout, sections: [...leadSections, ...other] };
  }

  // Keep the source chronology and use the strongest source bullets that fit with
  // education. The saved document still holds the full detail.
  let compact = career;
  for (const limit of [3, 2, 1]) {
    compact = career.map(section => ({
      ...section,
      items: section.items.map(item => {
        if (item.type !== 'entry' || item.bullets.length <= limit) return item;
        const quantified = (bullet: string) => /\b\d+(?:[.,]\d+)?\s*(?:%|\+|×|x\b)|[$€£]\s*\d/iu.test(bullet);
        const bullets = item.bullets.map((text, index) => ({ text, index }))
          .sort((a, b) => Number(quantified(b.text)) - Number(quantified(a.text)))
          .slice(0, limit)
          .sort((a, b) => a.index - b.index)
          .map(({ text }) => text);
        return { ...item, bullets };
      }),
    }));
    if (paginateSections({ ...layout, sections: [...summary, ...compact] }, measure).pageCount === 1) break;
  }
  return { ...layout, sections: [...summary, ...compact, ...other] };
}

export function paginateCv(layout: ResumeLayout, measure: CvMeasure = pdfTextWidth): CvPagination {
  return paginateSections(selectResumeLayout(layout, measure), measure);
}

function paginateSections(layout: ResumeLayout, measure: CvMeasure): CvPagination {
  const {
    pageWidth, pageHeight, margin, nameSize, sectionSize, bodySize, contactSize, metaSize, lineHeight,
  } = CV_LAYOUT;
  const top = pageHeight - margin;
  const available = pageWidth - margin * 2;
  const step = (size: number) => size * lineHeight;
  const ops: CvDrawOp[] = [];
  const runs: CvRun[] = [];
  let page = 1;
  let y = top;

  function ensure(height: number) {
    if (y - height >= margin) return;
    page += 1;
    y = top;
  }

  function wrapped(value: string, font: CvFont, size: number, maxWidth: number): string[] {
    return wrapLines(value, maxWidth, line => measure(font, line, size));
  }

  function xFor(line: string, size: number, options: TextOptions): number {
    if (options.align === 'center') return (pageWidth - measure(options.font ?? 'regular', line, size)) / 2;
    if (options.align === 'right') return pageWidth - margin - measure(options.font ?? 'regular', line, size);
    return options.x ?? margin;
  }

  function emitRun(kind: CvRunKind, segment: Segment, size: number, font: CvFont,
    align: 'center' | 'right' | undefined, bullet: boolean) {
    runs.push({
      kind, text: segment.lines.join('\n'), page: segment.page, x: segment.x, y: segment.y,
      size, font, align, bullet: bullet && segment.starts,
    });
  }

  function text(value: string, options: TextOptions) {
    const size = options.size ?? bodySize;
    const font = options.font ?? 'regular';
    const lines = wrapped(value, font, size, available - (options.x ? options.x - margin : 0));
    y -= options.gapBefore ?? 0;
    ensure((options.minLines ?? 1) * step(size));

    let segment: Segment | undefined;
    const flush = () => {
      if (segment) emitRun(options.kind, segment, size, font, options.align, Boolean(options.bullet));
      segment = undefined;
    };
    lines.forEach((line, index) => {
      ensure(step(size));
      if (!segment || segment.page !== page) {
        flush();
        segment = { page, lines: [], y, x: xFor(line, size, options), starts: index === 0 };
      }
      segment.lines.push(line);
      ops.push({
        kind: 'text', page, x: xFor(line, size, options), y, size, font, text: line,
        bullet: Boolean(options.bullet) && index === 0,
      });
      y -= step(size);
    });
    flush();
    y -= options.gapAfter ?? 0;
  }

  function row(left: string, right: string | undefined, options: RowOptions) {
    const size = options.size ?? bodySize;
    const font = options.font ?? 'regular';
    const leftLines = wrapped(left, font, size, available * 0.66);
    const rightLines = right ? wrapped(right, 'regular', metaSize, available * 0.3) : [];
    const leftStep = step(size);
    const rightStep = step(metaSize);
    const leftHeight = leftLines.length * leftStep;
    const rightHeight = rightLines.length * rightStep;
    y -= options.gapBefore ?? 0;
    ensure(Math.max(leftHeight, rightHeight));
    const rowY = y;

    leftLines.forEach((line, index) => {
      ops.push({ kind: 'text', page, x: margin, y: rowY - index * leftStep, size, font, text: line, bullet: false });
    });
    rightLines.forEach((line, index) => {
      ops.push({
        kind: 'text', page, x: pageWidth - margin - measure('regular', line, metaSize),
        y: rowY - index * rightStep, size: metaSize, font: 'regular', text: line, bullet: false,
      });
    });
    emitRun(options.leftKind, { page, lines: leftLines, y: rowY, x: margin, starts: true },
      size, font, undefined, false);
    if (options.rightKind && rightLines.length) {
      emitRun(options.rightKind, { page, lines: rightLines, y: rowY, x: margin, starts: true },
        metaSize, 'regular', 'right', false);
    }
    y = rowY - Math.max(leftHeight, rightHeight);
    y -= options.gapAfter ?? 0;
  }

  function bullet(value: string) {
    const size = bodySize;
    const lines = wrapped(value, 'regular', size, available - 14);
    ensure(lines.length * step(size));
    text(value, { size, x: margin + 14, bullet: true, gapAfter: 2, kind: 'bullet' });
  }

  function rule() {
    ensure(step(sectionSize));
    ops.push({ kind: 'rule', page, y: y + 4 });
  }

  function keepTogether(draw: () => void) {
    const startPage = page;
    const startY = y;
    const firstOp = ops.length;
    const firstRun = runs.length;
    draw();
    if (page === startPage || startY === top || ops[firstOp]?.page !== startPage) return;

    const endPage = page;
    const endY = y;
    const splitOps = ops.splice(firstOp);
    const splitRuns = runs.splice(firstRun);
    page = startPage + 1;
    y = top;
    draw();
    if (page === startPage + 1) return;

    // Blocks taller than a full page must flow to preserve all source text.
    ops.splice(firstOp, Infinity, ...splitOps);
    runs.splice(firstRun, Infinity, ...splitRuns);
    page = endPage;
    y = endY;
  }

  function emphasizedLine(value: string) {
    // Fold whitespace like wrapLines and keep a style for each character.
    const words: EmphasisSpan[][] = [[]];
    const separators: EmphasisSpan[] = [];
    for (const span of parseEmphasis(value)) {
      for (const character of span.text) {
        const word = words.at(-1)!;
        if (/\s/u.test(character)) {
          if (word.length) {
            words.push([]);
            separators.push({ text: ' ', bold: span.bold });
          }
        } else {
          word.push({ text: character, bold: span.bold });
        }
      }
    }

    const fontFor = (span: EmphasisSpan): CvFont => span.bold ? 'bold' : 'regular';
    const width = (span: EmphasisSpan) => measure(fontFor(span), span.text, bodySize);
    let spans: EmphasisSpan[] = [];
    let lineWidth = 0;
    const flush = () => {
      if (!spans.length) return;
      ensure(step(bodySize));
      runs.push({ kind: 'paragraph', page, x: margin, y, size: bodySize, font: 'regular',
        bullet: false, spans, text: spans.map(span => span.text).join('') });
      let x = margin;
      for (let i = 0; i < spans.length; i += 1) {
        const span = spans[i];
        ops.push({ kind: 'text', page, x, y, size: bodySize, font: fontFor(span), text: span.text, bullet: false });
        x += width(span);
        const next = spans[i + 1];
        if (next && next.bold !== span.bold) {
          x += span.text.length > 15 ? 1.6 : 0.6;
        }
      }
      y -= step(bodySize);
      spans = [];
      lineWidth = 0;
    };
    const append = (span: EmphasisSpan) => {
      const previous = spans.at(-1);
      if (previous?.bold === span.bold) previous.text += span.text;
      else spans.push({ ...span });
      lineWidth += width(span);
    };
    for (const [index, word] of words.filter(word => word.length).entries()) {
      const space = separators[index - 1] ?? { text: ' ', bold: false };
      const wordWidth = word.reduce((sum, span) => sum + width(span), 0);
      if (lineWidth && lineWidth + width(space) + wordWidth > available) flush();
      if (lineWidth) append(space);
      for (const character of word) {
        if (lineWidth && lineWidth + width(character) > available) flush();
        append(character);
      }
    }
    flush();
  }

  function drawItem(item: ResumeItem) {
    if (item.type === 'entry') {
      row(item.title, item.meta, { font: 'bold', gapAfter: 2, leftKind: 'entry-title', rightKind: 'entry-meta' });
      if (item.subtitle) {
        row(item.subtitle, item.subtitleMeta, {
          font: 'italic', size: metaSize + 1, gapAfter: 4,
          leftKind: 'subtitle', rightKind: 'subtitle-meta',
        });
      }
      item.bullets.forEach(bullet);
      if (item.stack) {
        row(`${item.stack.label}:`, item.stack.text, {
          font: 'bold', size: metaSize, gapBefore: 3, gapAfter: 5,
          leftKind: 'stack-label', rightKind: 'stack-value',
        });
      }
      y -= 5;
      return;
    }
    if (item.type === 'bullets') { item.items.forEach(bullet); return; }
    if (item.type === 'paragraph') {
      if (item.letterRole === 'recipient') {
        const recipientLines = item.text.split('\n').map(line => line.replace(/^\*\*|\*\*$/gu, '').trim()).filter(Boolean);
        const [firstLine, ...restLines] = recipientLines;
        if (firstLine) {
          if (item.rightMeta) {
            row(firstLine, item.rightMeta, {
              font: 'bold', size: bodySize, gapAfter: restLines.length ? 2 : 16,
              leftKind: 'entry-title', rightKind: 'entry-meta',
            });
          } else {
            text(firstLine, { font: 'bold', size: bodySize, gapAfter: restLines.length ? 2 : 14, kind: 'entry-title' });
          }
        }
        restLines.forEach((line, idx) => {
          text(line, { size: bodySize, gapAfter: idx === restLines.length - 1 ? 16 : 2, kind: 'paragraph' });
        });
        return;
      }
      if (item.letterRole === 'date') {
        text(item.text, { size: metaSize, align: 'right', gapAfter: 16, kind: 'entry-meta' });
        return;
      }
      if (item.letterRole === 'subject') {
        const subjectLines = wrapped(item.text, 'bold', sectionSize, available);
        y -= 2;
        for (const line of subjectLines) {
          ensure(step(sectionSize));
          runs.push({
            kind: 'paragraph', page, x: margin, y, size: sectionSize, font: 'bold',
            bullet: false, spans: [{ text: line, bold: true }], text: line,
          });
          ops.push({ kind: 'text', page, x: margin, y, size: sectionSize, font: 'bold', text: line, bullet: false });
          y -= step(sectionSize);
        }
        y -= 14;
        return;
      }
      if (item.letterRole === 'salutation') {
        text(item.text, { size: bodySize, gapAfter: 10, kind: 'paragraph' });
        return;
      }
      if (item.letterRole === 'closing') {
        text(item.text, { size: bodySize, gapBefore: 8, gapAfter: 14, kind: 'paragraph' });
        return;
      }
      if (item.letterRole === 'signature') {
        text(item.text, { font: 'bold', size: bodySize, gapAfter: 4, kind: 'entry-title' });
        return;
      }
      for (const line of item.text.split('\n')) {
        if (item.inlineEmphasis && parseEmphasis(line).some(span => span.bold)) emphasizedLine(line);
        else text(line, { kind: 'paragraph' });
      }
      y -= item.letterRole === 'body' ? 9 : 4;
      return;
    }
    const stack = item.type === 'stack' ? item.stack : item;
    if (item.type === 'field') {
      text(`${stack.label}: ${stack.text}`, { gapAfter: 3, kind: 'paragraph' });
      return;
    }
    row(`${stack.label}:`, stack.text, {
      font: 'bold', size: metaSize, gapAfter: 4,
      leftKind: 'stack-label', rightKind: 'stack-value',
    });
  }

  function drawSection(section: ResumeSection) {
    const [first, ...rest] = section.items;
    if (!first) return;
    keepTogether(() => {
      if (section.heading) {
        text(sectionLabel(section.heading), {
          size: sectionSize, font: 'bold', gapBefore: 11, gapAfter: 2, minLines: 2, kind: 'heading',
        });
        rule();
        y -= 8;
      }
      drawItem(first);
    });
    rest.forEach(item => keepTogether(() => drawItem(item)));
  }

  if (layout.name) text(layout.name, { size: nameSize, font: 'bold', align: 'center', gapAfter: 2, kind: 'name' });
  for (const contact of layout.contacts) {
    text(contact, { size: contactSize, align: 'center', gapAfter: 1, kind: 'contact' });
  }
  if (layout.isLetter && (layout.name || layout.contacts.length)) {
    y -= 6;
    rule();
    y -= 20;
  } else if (layout.name || layout.contacts.length) {
    y -= 10;
  }

  layout.sections.forEach(drawSection);
  return { pageCount: page, ops, runs };
}
