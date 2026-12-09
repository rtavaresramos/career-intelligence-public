import type { ContactMetadata, Section } from './schema.ts';

export const normalize = (value: string) => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
export const words = (value: string) => value.match(/[\p{L}\p{N}]+/gu) ?? [];
const headings: [Section, RegExp][] = [
  ['summary', /^(resumo(?: profissional)?|perfil profissional|summary|professional summary|profile)$/],
  ['experience', /^(experiencias?(?: profissionais?)?|(?:work |professional )?experience|employment)$/],
  ['education', /^(formacao(?: academica)?|educacao|education)$/],
  ['skills', /^(competencias(?: tecnicas)?|habilidades(?: tecnicas)?|(?:(?:technical|professional) )?skills|tecnologias)$/],
  ['projects', /^(projetos|projects|projects (?:and|&) open source|projetos e open source)$/],
  ['evidence', /^(evidencias|evidence|portfolio)$/],
];
const email = /\b[\w.+-]+@[\w.-]+\.[a-z]{2,}\b/i;
const phone = /(?:^|\s)(?:\+\d{1,3}[ -]?)?(?:\(\d{2,3}\)|\d{2,3})[ .-]?\d{3,5}[ .-]\d{4}\b/;
const link = /(?:https?:\/\/|www\.)\S+|(?:linkedin\.com|github\.com)\/\S+/i;
const location = /(?:\b(?:location|localizacao|cidade|country)\s*:|\b(?:remote|remoto|brazil|brasil|portugal|germany|alemanha|berlin|berlim|eua)\b|^\s*[\p{L} .-]{2,},\s*[A-Z]{2}\b)/iu;
const name = /^(?:Nome|Name):\s*([\p{L} '-]+)$|^\p{Lu}[\p{L}'-]+(?:\s+(?:(?:da|de|do|dos|das)\s+)?\p{Lu}[\p{L}'-]+){1,4}$/u;

export function containsDirectContact(line: string) {
  return email.test(line) || phone.test(line) || link.test(line);
}

export interface TextLine {
  text: string;
  section: Section;
}

export function documentSectionHeading(line: string): Section | undefined {
  return headings.find(([, pattern]) => pattern.test(normalize(line.trim()).replace(/^#+\s*|[:\s]+$/g, '')))?.[0];
}

export function readDocument(text: string) {
  const lines: TextLine[] = [];
  const sections = new Set<Section>();
  const contact: ContactMetadata = { hasName: false, hasValidEmail: false, hasPhoneOrProfessionalLink: false, hasLocationOrRemote: false };
  let current: Section = 'header';
  for (const [index, raw] of text.split(/\r?\n/).entries()) {
    const line = raw.trim();
    if (!line) continue;
    const heading = documentSectionHeading(line);
    if (heading) {
      current = heading;
      sections.add(current);
      continue;
    }
    const hasName = current === 'header' && index < 4 && name.test(line);
    const hasEmail = email.test(line);
    const hasLink = link.test(line);
    const hasPhone = phone.test(line);
    const hasLocation = current === 'header' && location.test(normalize(line));
    contact.hasName ||= hasName;
    contact.hasValidEmail ||= hasEmail;
    contact.hasPhoneOrProfessionalLink ||= hasPhone || (current === 'header' && hasLink);
    contact.hasLocationOrRemote ||= hasLocation;
    // Omit the whole contact line so other identifiers beside the detected value stay out of evidence.
    if (hasName || hasEmail || hasPhone || hasLocation || hasLink) continue;
    lines.push({ text: line, section: current === 'header' ? 'body' : current });
  }
  return { lines, sections, contact };
}

export function language(text: string): 'pt' | 'en' | 'unknown' {
  const pt = new Set('de do da com para uma nossos requisitos experiencia competencias em mais voce'.split(' '));
  const en = new Set('the with for and our you required experience skills from your will'.split(' '));
  let difference = 0;
  for (const word of words(normalize(text))) difference += Number(pt.has(word)) - Number(en.has(word));
  return difference > 0 ? 'pt' : difference < 0 ? 'en' : 'unknown';
}
