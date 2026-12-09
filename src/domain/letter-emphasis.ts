export interface EmphasisSpan {
  text: string;
  bold: boolean;
}

export function parseEmphasis(text: string): EmphasisSpan[] {
  return text.split(/(\*\*[^*\r\n]+\*\*)/u).filter(Boolean).map(part =>
    part.startsWith('**') && part.endsWith('**')
      ? { text: part.slice(2, -2), bold: true }
      : { text: part, bold: false });
}

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const result = /\b(?:\d+(?:[.,]\d+)?%|\d+\+? (?:languages?(?: and regional variants)?|markets|teams|users|customers|years|hours|days)\b)/giu;
const tenure = /\b(?:one|two|three|four|five|six|seven|eight|nine|ten) years\b/giu;
const project = /\b[A-Z][\w-]+(?: [A-Z][\w-]+){1,3} \d+(?:\.\d+)+\b/gu;
const ownership = /\b(?:overall technical lead|technical lead|end-to-end product ownership|product engineer)\b/giu;

export function emphasizeLetter(text: string, company: string, skills: string[]): string {
  const skill = skills.length
    ? new RegExp(`(?<![\\p{L}\\p{N}])(?:${[...skills].sort((a, b) => b.length - a.length).map(escape).join('|')})(?![\\p{L}\\p{N}])`, 'giu')
    : null;
  let remaining = 7;
  const seen = new Set<string>();
  return text.split(/\r?\n/).map(line => {
    const trimmed = line.trim();
    if (!trimmed || line.includes('**')) return line;
    if (/^(?:application for|subject:|re:|candidatura (?:a|para)|bewerbung (?:als|um))\s+\S/iu.test(trimmed)
      || (company && trimmed === company)) return `**${trimmed}**`;
    if (remaining === 0 || !/[.!?]$/u.test(trimmed)) return line;

    const matches: RegExpMatchArray[] = [];
    for (const pattern of [project, result, tenure, ownership, skill]) {
      if (!pattern) continue;
      for (const match of line.matchAll(pattern)) {
        const key = match[0].toLowerCase();
        if (seen.has(key) || matches.some(previous =>
          match.index! < previous.index! + previous[0].length && previous.index! < match.index! + match[0].length)) continue;
        seen.add(key);
        matches.push(match);
        if (matches.length === 2 || matches.length === remaining) break;
      }
      if (matches.length === 2 || matches.length === remaining) break;
    }
    remaining -= matches.length;
    return matches.sort((a, b) => b.index! - a.index!).reduce((value, match) =>
      value.slice(0, match.index) + `**${match[0]}**` + value.slice(match.index! + match[0].length), line);
  }).join('\n');
}
