import taxonomy from './taxonomy/skills.v1.json' with { type: 'json' };
import { containsDirectContact, normalize, type TextLine } from './normalizer.ts';
import type { Priority, Requirement, SkillMatch } from './schema.ts';

const escape = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const terms = taxonomy.terms.map(([canonical, ...aliases]) => ({
  canonical,
  pattern: new RegExp(
    '(?<![\\p{L}\\p{N}])(?:' + (canonical === 'Go' ? '[Gg]olang|Go' : [canonical, ...aliases].sort((a,b) => b.length-a.length).map(escape).join('|')) + ')(?![\\p{L}\\p{N}])',
    canonical === 'Go' ? 'u' : 'iu',
  ),
}));
const optional = /\b(desejave(?:l|is)|diferencia(?:l|is)|nice.to.have|preferred|bonus|optional|opcional)\b/;
const mandatory = /\b(obrigatori[oa]s?|requisitos?|required|must.have|requirements?)\b/;

export function requirements(text: string) {
  const requirements = new Map<string, Requirement>();
  const uncatalogedTerms = new Set<string>();
  let priority: Priority = 'must_have';
  for (const raw of text.split(/\r?\n/).filter(line => !containsDirectContact(line)).flatMap(line => line.split(/;|(?<=\.)\s+/))) {
    const line = raw.trim();
    const plain = normalize(line);
    if (mandatory.test(plain)) priority = 'must_have';
    if (optional.test(plain)) priority = 'nice_to_have';
    const found = terms.filter(({ pattern }) => pattern.test(line));
    for (const term of found) {
      const previous = requirements.get(term.canonical);
      if (previous?.jdPriority !== 'must_have') requirements.set(term.canonical, { canonical_term: term.canonical, jdPriority: priority });
    }
    if (!found.length && line && (mandatory.test(plain) || optional.test(plain) || /^[-*•]/.test(line))) {
      const subject = line.replace(/^[-*•\s]+/, '').replace(/^[^:]{1,32}:\s*/, '');
      if (/^[\p{L}][\p{L}\s+#./-]{2,69}$/u.test(subject) && !/@|https?:|\b(?:cidade|localizacao|location|remoto|remote)\b/i.test(normalize(subject))) uncatalogedTerms.add(subject);
    }
  }
  return { requirements: [...requirements.values()], uncatalogedTerms: [...uncatalogedTerms] };
}

export function matchSkills(requirements: Requirement[], lines: TextLine[]) {
  const context = new Set(['experience', 'projects', 'evidence']);
  const ranked = [...lines.filter(line => context.has(line.section)), ...lines.filter(line => !context.has(line.section))];
  const matched: SkillMatch[] = [];
  const missingFromDocument: Requirement[] = [];
  for (const requirement of requirements) {
    const pattern = terms.find(term => term.canonical === requirement.canonical_term)?.pattern;
    let match: SkillMatch | undefined;
    for (const line of ranked) {
      const variant = pattern?.exec(line.text);
      if (!variant) continue;
      const start = Math.max(0, variant.index - 100);
      match = { ...requirement, matched_variant: variant[0], section: line.section, excerpt: line.text.slice(start, variant.index + variant[0].length + 100) };
      break;
    }
    if (match) matched.push(match);
    else missingFromDocument.push(requirement);
  }
  return { matched, missingFromDocument };
}
