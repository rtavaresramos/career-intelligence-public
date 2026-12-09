import { containsDirectContact, normalize } from './grader/normalizer.ts';

// Shared by the PDF composer and the on-screen preview. Values are PDF points;
// the preview scales them to CSS pixels through the same proportions.
export const CV_LAYOUT = {
  pageWidth: 595.28,
  pageHeight: 841.89,
  margin: 40,
  nameSize: 18,
  sectionSize: 11,
  bodySize: 10,
  lineHeight: 1.4,
  contactSize: 9,
  metaSize: 9,
  ruleWidth: 0.5,
} as const;

export interface ResumeStack { label: string; text: string }
export interface ResumeEntry {
  type: 'entry';
  title: string;
  meta?: string;
  subtitle?: string;
  subtitleMeta?: string;
  bullets: string[];
  stack?: ResumeStack;
}
export type LetterBlockRole = 'recipient' | 'date' | 'subject' | 'salutation' | 'body' | 'closing' | 'signature';
export type ResumeItem = ResumeEntry
  | { type: 'bullets'; items: string[] }
  | { type: 'paragraph'; text: string; inlineEmphasis?: boolean; letterRole?: LetterBlockRole; rightMeta?: string }
  | { type: 'stack'; stack: ResumeStack }
  | { type: 'field'; label: string; text: string };
export interface ResumeSection { heading: string; items: ResumeItem[] }
export interface ResumeLayout {
  name?: string;
  contacts: string[];
  sections: ResumeSection[];
  isLetter?: boolean;
}

const SECTIONS: RegExp[] = [
  /^(resumo|perfil profissional|resumo profissional|summary|professional summary|profile)$/u,
  /^(experiencias?|experiencia profissional|experiencias profissionais|work experience|professional experience|employment|experience)$/u,
  /^(projetos|projects|projetos e open source|projects and open source|projects & open source)$/u,
  /^(formacao|formacao academica|educacao|education|ausbildung|studium)$/u,
  /^(cursos|certificacoes|courses and certifications|courses)$/u,
  /^(idiomas|languages|sprachen)$/u,
  /^(competencias|competencias tecnicas|habilidades|habilidades tecnicas|tecnologias|technical skills|professional skills|additional skills and knowledge|skills)$/u,
  /^(evidencias|evidence|portfolio)$/u,
];

const BULLET = /^\s*(?:[-*+•●▪]|\d{1,3}[.)])\s+(.+)$/u;
const DATE = /(?:\d{1,2}[./]\d{4}|(?:19|20)\d{2})(?:\s*[–—-]\s*(?:\d{1,2}[./]\d{4}|(?:19|20)\d{2}|presente|present|current|atual))?|presente|current/iu;
const FIELD = /^([^:]{1,40}):\s*(.+)$/u;
const PERSONAL_FIELD = /^(?:date (?:and place )?of birth|place of birth|nationality|marital status|data de nascimento|nacionalidade|estado civil)\b/iu;
const SKILLS = /^(?:professional skills|technical skills|skills|competencias(?: tecnicas)?|habilidades(?: tecnicas)?)$/iu;
const ADDITIONAL_SKILLS = /^additional skills and knowledge$/iu;
const ADDITIONAL_GROUP = /^(personal strengths|software|languages)(?:\s*:\s*|\s+|$)(.*)$/iu;
const LOCATION = /(?:remoto|remote|berlim|berlin|brasil|brazil|alemanha|germany|portugal|porto|lisboa|são paulo)/iu;

function headingKey(line: string): string {
  return normalize(line.replace(/^#+\s*/u, '').replace(/[:\s]+$/gu, ''));
}

function isSectionHeading(line: string): boolean {
  return SECTIONS.some(pattern => pattern.test(headingKey(line)));
}

export function isSummarySection(heading: string): boolean {
  return SECTIONS[0].test(headingKey(heading));
}

export function isCareerSection(heading: string): boolean {
  const key = headingKey(heading);
  return SECTIONS[1].test(key) || SECTIONS[3].test(key);
}

export function sectionLabel(heading: string): string {
  return heading.toLocaleUpperCase('pt-BR');
}

function splitDate(line: string): { title: string; meta?: string } {
  const match = DATE.exec(line);
  if (match?.index === 0) {
    const title = line.slice(match[0].length).replace(/^[\s·:—–|-]+/u, '');
    if (title) return { title, meta: match[0] };
  }
  if (!match || match.index < line.length - 40) return { title: line.trim() };
  const title = line.slice(0, match.index).trim().replace(/[\s—–·|-]+$/gu, '').trim();
  const suffix = line.slice(match.index + match[0].length).trim();
  const meta = [match[0].trim(), suffix].filter(Boolean).join(' ');
  return title ? { title, meta } : { title: meta };
}

function readHeader(lines: string[]): { layout: ResumeLayout; intro: string[]; start: number } {
  const end = lines.findIndex(isSectionHeading);
  const header = end === -1 ? lines : lines.slice(0, end);
  const layout: ResumeLayout = { contacts: [], sections: [] };
  const intro: string[] = [];
  for (const line of header) {
    const labeled = /^(?:nome|name)\s*:\s*(.+)$/iu.exec(line);
    if (labeled) { layout.name = labeled[1].trim(); continue; }
    const looksLikeName = !layout.name && line.length <= 60
      && /^\p{Lu}[\p{L}'.-]*(?:\s+(?:(?:da|de|do|dos|das)\s+)?\p{Lu}[\p{L}'.-]*){1,4}$/u.test(line);
    if (looksLikeName) { layout.name = line; continue; }
    if (containsDirectContact(line) || LOCATION.test(line)) { layout.contacts.push(line); continue; }
    intro.push(line);
  }
  return { layout, intro, start: end === -1 ? lines.length : end };
}

const LETTER_DATE = /^(?:[A-ZÀ-Ý][\p{L}\s.-]{1,30},\s*)?(?:\d{1,2}\s+(?:January|February|March|April|May|June|July|August|September|October|November|December|Januar|Februar|März|April|Mai|Juni|Juli|August|September|Oktober|November|Dezember|Janeiro|Fevereiro|Março|Abril|Maio|Junho|Julho|Agosto|Setembro|Outubro|Novembro|Dezembro)\s+\d{4}|(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{1,2},?\s+\d{4}|\d{1,2}[./-]\d{1,2}[./-]\d{4}|\d{4}-\d{2}-\d{2})$/iu;
const LETTER_SUBJECT = /^(?:\*\*)?(?:application for|subject:|re:|betreff:|candidatura (?:a|para)|bewerbung (?:als|um))\s+\S/iu;
const LETTER_SALUTATION = /^(?:dear|hello|hi|prezad[oa]s?|olá|sehr geehrte|hallo|à equipe|a equipe)\b[^.!?\n]{0,70}[,:]$/iu;
const LETTER_CLOSING = /^(?:kind regards|best regards|warm regards|sincerely|yours sincerely|yours faithfully|mit freundlichen grüßen|viele grüße|atenciosamente|cordialmente|regards),?$/iu;

export function buildLetterLayout(text: string): ResumeLayout {
  const lines = text.trim().split(/\r?\n/u);
  const contacts: string[] = [];
  let bodyStart = 0;
  let name: string | undefined;
  const first = lines[0]?.trim();
  if (first && lines[1] && containsDirectContact(lines[1])) {
    name = first.replace(/^(?:nome|name)\s*:\s*/iu, '');
    bodyStart = 1;
    while (bodyStart < lines.length && containsDirectContact(lines[bodyStart])) {
      contacts.push(lines[bodyStart].trim());
      bodyStart++;
    }
  }

  const rawBlocks = lines.slice(bodyStart).join('\n').trim().split(/\n[\t ]*\n+/u).filter(Boolean);
  const splitBlocks: string[] = [];
  for (const block of rawBlocks) {
    const blockLines = block.split(/\r?\n/u).map(line => line.trim()).filter(Boolean);
    if (blockLines.length <= 1) {
      if (blockLines[0]) splitBlocks.push(blockLines[0]);
      continue;
    }
    let buffer: string[] = [];
    const flushBuffer = () => {
      if (buffer.length) {
        splitBlocks.push(buffer.join('\n'));
        buffer = [];
      }
    };
    for (const line of blockLines) {
      const stripped = line.replace(/^\*\*|\*\*$/gu, '').trim();
      if (LETTER_DATE.test(stripped) || LETTER_SUBJECT.test(stripped) || LETTER_SALUTATION.test(stripped) || LETTER_CLOSING.test(stripped)) {
        flushBuffer();
        splitBlocks.push(line);
      } else {
        buffer.push(line);
      }
    }
    flushBuffer();
  }

  const items: ResumeItem[] = [];
  let seenSalutation = false;
  let seenClosing = false;

  for (let i = 0; i < splitBlocks.length; i += 1) {
    const block = splitBlocks[i];
    const stripped = block.replace(/^\*\*|\*\*$/gu, '').trim();

    if (!seenSalutation && LETTER_SUBJECT.test(stripped)) {
      items.push({ type: 'paragraph', text: stripped, inlineEmphasis: false, letterRole: 'subject' });
      continue;
    }
    if (!seenSalutation && LETTER_SALUTATION.test(stripped)) {
      seenSalutation = true;
      items.push({ type: 'paragraph', text: block, inlineEmphasis: false, letterRole: 'salutation' });
      continue;
    }
    if (!seenSalutation && LETTER_DATE.test(stripped)) {
      const prev = items.at(-1);
      if (prev?.type === 'paragraph' && prev.letterRole === 'recipient' && !prev.rightMeta) {
        prev.rightMeta = stripped;
      } else {
        items.push({ type: 'paragraph', text: stripped, inlineEmphasis: false, letterRole: 'date' });
      }
      continue;
    }
    if (!seenSalutation) {
      const blockLines = block.split('\n');
      const looksLikeRecipient = blockLines.length <= 3 && blockLines.every(line => line.length <= 65 && !/[.!?]$/.test(line.trim()));
      if (looksLikeRecipient) {
        const prev = items.at(-1);
        if (prev?.type === 'paragraph' && prev.letterRole === 'date') {
          items[items.length - 1] = {
            type: 'paragraph',
            text: block,
            inlineEmphasis: true,
            letterRole: 'recipient',
            rightMeta: prev.text,
          };
        } else {
          items.push({ type: 'paragraph', text: block, inlineEmphasis: true, letterRole: 'recipient' });
        }
        continue;
      }
    }
    if (LETTER_CLOSING.test(stripped)) {
      seenClosing = true;
      items.push({ type: 'paragraph', text: stripped, inlineEmphasis: false, letterRole: 'closing' });
      continue;
    }
    if (seenClosing && block.length <= 65 && !/[.!?]$/.test(stripped)) {
      items.push({ type: 'paragraph', text: stripped, inlineEmphasis: false, letterRole: 'signature' });
      continue;
    }
    items.push({ type: 'paragraph', text: block, inlineEmphasis: true, letterRole: 'body' });
  }

  return { name, contacts, isLetter: true, sections: [{ heading: '', items }] };
}

function asField(line: string, section: string): ResumeItem | undefined {
  const match = FIELD.exec(line);
  if (!match || line.includes('//')) return undefined;
  if (!/idiomas|languages|competencias|habilidades|skills|tecnologias/iu.test(headingKey(section))) return undefined;
  return { type: 'field', label: match[1].trim(), text: match[2].trim() };
}

export function buildResumeLayout(text: string): ResumeLayout {
  const raw = text.split(/\r?\n/u).map(line => line.trim()).filter(Boolean);
  const pageMarker = /^(?:CV|page|página)\s+\d+\s+(?:of|de|\/)\s+\d+$/iu;
  const firstMarker = raw.findIndex((line) => pageMarker.test(line));
  const originalHeader = firstMarker >= 0 && firstMarker <= 10 ? raw.slice(0, firstMarker) : [];
  const firstSection = raw.findIndex(isSectionHeading);
  const lines = raw.flatMap((line, index) => {
    if (firstSection > index && PERSONAL_FIELD.test(line)) return [];
    if (pageMarker.test(line) || /^(?:curriculum vitae|personal details)$/iu.test(line)) return [];
    if (index > firstMarker && originalHeader.includes(line)) return [];
    const pageHeaderName = originalHeader[0];
    if (pageHeaderName && index > firstMarker && line.endsWith(` ${pageHeaderName}`)
      && raw.slice(index + 1, index + 4).some((next) => pageMarker.test(next))) {
      return [line.slice(0, -pageHeaderName.length).trimEnd()];
    }
    return [line];
  });
  const { layout, intro, start } = readHeader(lines);
  let current: ResumeSection | undefined = intro.length
    ? { heading: '', items: intro.map(introLine => ({ type: 'paragraph', text: introLine })) }
    : undefined;
  let pending: ResumeEntry | undefined;
  let expectSubtitle = false;

  const push = (section: ResumeSection) => {
    if (current?.items.length) layout.sections.push(current);
    current = section;
    pending = undefined;
    expectSubtitle = false;
  };

  for (const [index, line] of lines.entries()) {
    if (index < start) continue;
    if (isSectionHeading(line)) {
      push({ heading: line, items: [] });
      continue;
    }
    if (!current) current = { heading: '', items: [] };
    const bullet = BULLET.exec(line);
    if (bullet) {
      const text = bullet[1].trim();
      if (pending) { pending.bullets.push(text); continue; }
      const last = current.items.at(-1);
      if (last?.type === 'bullets') { last.items.push(text); continue; }
      current.items.push({ type: 'bullets', items: [text] });
      continue;
    }
    const stack = /^(?:tech stack|stack|tecnologias)\s*:\s*(.+)$/iu.exec(line);
    if (stack) {
      const value = { label: 'Tech Stack', text: stack[1].trim() };
      if (pending && !pending.stack) { pending.stack = value; continue; }
      current.items.push({ type: 'stack', stack: value });
      pending = undefined;
      expectSubtitle = false;
      continue;
    }
    const dated = /experiencia|experience|employment|projetos|projects|formacao|education|ausbildung|studium/iu.test(headingKey(current.heading)) && line.length < 120;
    if (dated && splitDate(line).meta) {
      const { title, meta } = splitDate(line);
      pending = { type: 'entry', title, meta, bullets: [] };
      current.items.push(pending);
      expectSubtitle = true;
      continue;
    }
    const next = lines[index + 1];
    const afterNext = lines[index + 2];
    const hasSubtitle = next && next.length <= 90 && !BULLET.test(next) && !isSectionHeading(next)
      && afterNext && BULLET.test(afterNext);
    if (!expectSubtitle && SECTIONS[1].test(headingKey(current.heading))
      && /^\p{Lu}/u.test(line) && line.length <= 90 && !/[.!?;:]$/u.test(line)
      && next && (BULLET.test(next) || hasSubtitle)) {
      pending = { type: 'entry', title: line, bullets: [] };
      current.items.push(pending);
      expectSubtitle = Boolean(hasSubtitle);
      continue;
    }
    if (pending && expectSubtitle) {
      const parts = splitDate(line);
      pending.subtitle = parts.title;
      pending.subtitleMeta = parts.meta;
      expectSubtitle = false;
      continue;
    }
    const previousBullet = pending?.bullets.at(-1);
    if (pending && previousBullet && /^(?:\p{Ll}|[A-Z]{2,}\b)/u.test(line) && !/[.!?]$/u.test(previousBullet)) {
      pending.bullets[pending.bullets.length - 1] = `${previousBullet} ${line}`;
      continue;
    }
    const field = asField(line, current.heading);
    if (field) { current.items.push(field); pending = undefined; expectSubtitle = false; continue; }
    current.items.push({ type: 'paragraph', text: line });
    pending = undefined;
    expectSubtitle = false;
  }
  if (current?.items.length) layout.sections.push(current);
  const additional = layout.sections.find((section) => ADDITIONAL_SKILLS.test(headingKey(section.heading)));
  if (additional?.items.every((item) => item.type === 'paragraph')) {
    const groups = new Map<string, string[]>();
    let label = 'Other';
    for (const item of additional.items) {
      const group = ADDITIONAL_GROUP.exec(item.text);
      if (group) label = group[1].toLowerCase();
      const value = group ? group[2].trim() : item.text;
      if (value) groups.set(label, [...(groups.get(label) ?? []), value]);
    }
    if (groups.has('software') || groups.has('languages')) {
      const skills = layout.sections.find((section) => SKILLS.test(headingKey(section.heading)));
      const software = groups.get('software');
      if (skills && software) skills.items.unshift({ type: 'field', label: 'Software', text: software.join(' · ') });
      if (skills) groups.delete('software');
      const languages = groups.get('languages');
      if (languages) {
        layout.sections.push({ heading: 'Languages', items: [{ type: 'paragraph', text: languages.join(' · ') }] });
        groups.delete('languages');
      }
      additional.items = [...groups].map(([key, values]) => ({
        type: 'field', label: key === 'personal strengths' ? 'Personal strengths' : key, text: values.join(' · '),
      }));
    }
  }
  for (const section of layout.sections) {
    if (SKILLS.test(headingKey(section.heading)) && section.items.filter((item) => item.type === 'paragraph').length > 2) {
      const compacted = section.items.flatMap((item) => item.type === 'paragraph' ? [item.text] : []);
      section.items = [
        ...section.items.filter((item) => item.type !== 'paragraph'),
        { type: 'paragraph', text: compacted.join(' · ') },
      ];
    }
  }
  const skills = layout.sections.find((section) => SKILLS.test(headingKey(section.heading)));
  if (skills) {
    const index = layout.sections.indexOf(skills);
    const experience = layout.sections.findIndex((section) => /experience|experiencia|employment/u.test(headingKey(section.heading)));
    if (experience >= 0 && experience < index) {
      layout.sections.splice(index, 1);
      layout.sections.splice(experience, 0, skills);
    }
  }
  layout.sections = layout.sections.filter((section) => section.items.length);
  return layout;
}

export function resumeTextLines(layout: ResumeLayout): string[] {
  const lines: string[] = [];
  if (layout.name) lines.push(layout.name);
  lines.push(...layout.contacts);
  for (const section of layout.sections) {
    if (section.heading) lines.push(sectionLabel(section.heading));
    for (const item of section.items) {
      if (item.type === 'entry') {
        lines.push(item.title);
        if (item.meta) lines.push(item.meta);
        if (item.subtitle) lines.push(item.subtitle);
        if (item.subtitleMeta) lines.push(item.subtitleMeta);
        lines.push(...item.bullets.map(bullet => `• ${bullet}`));
        if (item.stack) lines.push(`${item.stack.label}:`, item.stack.text);
      } else if (item.type === 'bullets') {
        lines.push(...item.items.map(bullet => `• ${bullet}`));
      } else if (item.type === 'paragraph') {
        lines.push(item.text);
        if (item.rightMeta) lines.push(item.rightMeta);
      } else if (item.type === 'stack') {
        lines.push(`${item.stack.label}:`, item.stack.text);
      } else {
        lines.push(`${item.label}:`, item.text);
      }
    }
  }
  return lines;
}
