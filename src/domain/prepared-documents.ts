import { emphasizeLetter } from './letter-emphasis.ts';
import { selectResumeLayout } from './pdf/cv-pagination.ts';
import { buildResumeLayout, resumeTextLines } from './curriculum-layout.ts';
import { deslopDashes } from './application-quality-checks.ts';
import { availableDocumentVersions } from './grader/document-versions.ts';
import { readDocument } from './grader/normalizer.ts';
import { evaluateDocuments } from './grader/scorer.ts';
import rules from './grader/ruleset.v1.json' with { type: 'json' };
import type { GraderReport } from './grader/schema.ts';
import { matchSkills, requirements } from './grader/skill-matcher.ts';
import { rankEvidenceForJob } from './hr-screen-playbook.ts';
import type { DocumentKind, ProfileState } from './profile.ts';
import type { JobApplication } from './types.ts';

interface DocumentPart {
  heading?: string;
  text: string;
  origin: string;
  referenceId: string;
}

export interface DocumentChange {
  label: string;
  before?: string;
  after: string;
}

export interface PreparedDocument {
  kind: DocumentKind;
  title: string;
  parts: DocumentPart[];
  changes?: DocumentChange[];
  letterEmphasis?: { company: string; skills: string[] };
}

export interface PreparationDraft {
  documents: { cv: PreparedDocument; letter?: PreparedDocument };
  report: GraderReport;
  resumeReport: NonNullable<GraderReport['documents']['cv']>;
}

export function stripEmojis(text: string): string {
  return text
    .replace(/[\u{1F1E6}-\u{1F1FF}]/gu, '')
    .replace(/\p{Extended_Pictographic}/gu, '')
    .replace(/[\uFE0E\uFE0F\u200D]/gu, '')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/ +([,.;:!?])/g, '$1');
}

export function preparedText(document: PreparedDocument, emphasis = true): string {
  const raw = document.parts.map(part => [part.heading, part.text].filter(Boolean).join('\n')).join('\n\n');
  const text = deslopDashes(stripEmojis(raw));
  const formatting = document.letterEmphasis;
  return emphasis && formatting ? emphasizeLetter(text, stripEmojis(formatting.company).trim(), formatting.skills) : text;
}

function fitDocument(document: PreparedDocument): PreparedDocument {
  let remaining = rules.documentMaximum;
  const parts: DocumentPart[] = [];
  for (const part of document.parts) {
    const overhead = (parts.length ? 2 : 0) + (part.heading ? part.heading.length + 1 : 0);
    if (remaining <= overhead) break;
    const text = part.text.slice(0, remaining - overhead).trimEnd().replace(/[\ud800-\udbff]$/, '');
    if (!text) continue;
    parts.push({
      ...part,
      text,
      origin: text.length < part.text.trimEnd().length ? `${part.origin} (excerpt)` : part.origin,
    });
    remaining -= text.length + overhead;
  }
  return { ...document, parts };
}

function syncLetterHeaderWithCv(letterText: string, cvText: string): string {
  const cvLayout = buildResumeLayout(cvText);
  if (!cvLayout.name || !cvLayout.contacts.length) return letterText;
  const lines = letterText.trim().split(/\r?\n/u);
  if (lines.length < 2) return letterText;
  const first = lines[0].trim().replace(/^(?:nome|name)\s*:\s*/iu, '');
  if (first.toLowerCase() !== cvLayout.name.toLowerCase()) return letterText;
  let idx = 1;
  while (idx < lines.length && (lines[idx].includes('@') || /https?:\/\/|linkedin\.com|github\.com|\|/i.test(lines[idx]))) {
    idx += 1;
  }
  if (idx === 1) return letterText;
  return [cvLayout.name, ...cvLayout.contacts, ...lines.slice(idx)].join('\n');
}

function tailorLetter(text: string, job: JobApplication, cvText?: string): string {
  const date = new Intl.DateTimeFormat('en-GB', { dateStyle: 'long' }).format(new Date());
  const cleanCompany = stripEmojis(job.company).trim();
  const cleanRole = stripEmojis(job.role).trim();
  const fields: Record<string, string> = {
    'company name': cleanCompany,
    company: cleanCompany,
    'job title': cleanRole,
    role: cleanRole,
    position: cleanRole,
    'hiring manager name or hiring team': 'Hiring Team',
    'ms/mr last name | hiring team': 'Hiring Team',
    'hiring team': 'Hiring Team',
    date,
  };
  const filled = stripEmojis(
    text
      .replace(/[^.!?\n]*\[1 specific sentence[^\]\n]*\][.!?]?/gi, '')
      .replace(/[^.!?\n]*\[start date\][.!?]?/gi, '')
      .replace(/^[ \t]*\[(?:postal code & city|optional:[^\]\n]*|optional for [^\]\n]*)\][ \t]*(?:\r?\n|$)/gim, '')
      .replace(/\[([^\]\n]+)\]|\{\{([^{}\n]+)\}\}/g,
        (token, bracket: string | undefined, brace: string | undefined) => {
          const key = (bracket ?? brace ?? '').trim().toLowerCase();
          return Object.hasOwn(fields, key) ? fields[key] : token;
        }),
  )
    .split(/\r?\n/).map(line => line.trimEnd()).join('\n').replace(/\n{3,}/g, '\n\n').trim();
  return cvText ? syncLetterHeaderWithCv(filled, cvText) : filled;
}

export const RESUME_DOWNLOAD_MINIMUM = 70;

export function resumeReady(score: number | null): boolean {
  return score !== null && score >= RESUME_DOWNLOAD_MINIMUM;
}

export function prepareDocuments(
  job: JobApplication,
  profile: ProfileState,
): PreparationDraft {
  if (profile.cleanupPending) throw new Error('Finish cleanup in Documents before generating.');
  const versions = availableDocumentVersions(profile);
  const cv = versions.find(version => version.kind === 'cv' && version.id === profile.activeDocuments.cv);
  const letter = versions.find(version => version.kind === 'letter' && version.id === profile.activeDocuments.letter);
  if (!cv) throw new Error('Choose a base resume in Documents before generating.');

  const jobRequirements = requirements(job.jobDescription).requirements;
  const ragScores = new Map(
    rankEvidenceForJob(job, profile.evidence, profile.evidence.length || 1).map((ref) => [ref.id, ref.score]),
  );
  const cvHasProjectsSection = /^\s*(?:#+\s*)?(?:projetos|projects)\s*:?\s*$/im.test(cv.text);
  const maxAppendedEvidence = cvHasProjectsSection ? 2 : 4;
  const rankedEvidence = profile.evidence
    .map((item, index) => ({
      item,
      index,
      matches: matchSkills(jobRequirements, readDocument(item.text).lines).matched.length,
      ragScore: ragScores.get(item.id) ?? 0,
    }))
    .filter(({ matches, ragScore }) => matches > 0 || ragScore >= 6)
    .sort((a, b) => b.matches - a.matches || b.ragScore - a.ragScore || a.index - b.index)
    .slice(0, maxAppendedEvidence);
  const compactEvidenceText = (raw: string) => {
    if (!cvHasProjectsSection) return raw;
    const lines = raw.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
    const title = lines[0] ?? '';
    const firstSentence = (lines.slice(1).join(' ').match(/^[^.!?]+[.!?]/)?.[0] ?? lines[1] ?? '').trim();
    return firstSentence ? `• ${title}: ${firstSentence}` : `• ${title}`;
  };
  const parts = rankedEvidence.map(({ item }, index) => ({
      heading: index === 0 ? (cvHasProjectsSection ? 'Evidence' : 'Projects') : undefined,
      text: compactEvidenceText(item.text),
      origin: `Evidence ${index + 1} from profile`,
      referenceId: item.id,
    }));

  const cvChanges: DocumentChange[] = parts.map((part, index) => ({
    label: `RAG Evidence ${index + 1}`,
    after: part.text.replace(/^•\s*/, ''),
  }));
  const letterChanges: DocumentChange[] = letter
    ? [{
        label: 'Template fields filled',
        after: `Personalized for ${stripEmojis(job.role).trim()} at ${stripEmojis(job.company).trim()} with current date.`,
      }]
    : [];

  const documents: PreparationDraft['documents'] = {
    cv: {
      kind: 'cv',
      title: 'Resume',
      changes: cvChanges,
      parts: [{
        text: cv.text,
        origin: `${cv.title} · Version ${cv.version}`,
        referenceId: cv.id,
      }, ...parts],
    },
    ...(letter ? { letter: fitDocument({
      kind: 'letter',
      title: 'Cover letter',
      changes: letterChanges,
      parts: [{
        text: tailorLetter(letter.text, job, cv.text),
        origin: `${letter.title} · Version ${letter.version}`,
        referenceId: letter.id,
      }],
    }) } : {}),
  };

  return scorePreparationDraft(job, documents);
}

export function scorePreparationDraft(job: JobApplication, inputDocuments: PreparationDraft['documents']): PreparationDraft {
  const documents = { ...inputDocuments, cv: fitDocument(inputDocuments.cv) };

  const cvText = resumeTextLines(selectResumeLayout(buildResumeLayout(preparedText(documents.cv)))).join('\n');
  const input = { role: job.role, company: job.company, jobDescription: job.jobDescription };
  const resume = evaluateDocuments({ ...input, documents: { cv: cvText } });
  if (!resume.ok) throw new Error(resume.message);
  if (documents.letter) {
    const matches = matchSkills(requirements(job.jobDescription).requirements, readDocument(preparedText(documents.letter, false)).lines);
    documents.letter = {
      ...documents.letter,
      letterEmphasis: { company: job.company, skills: matches.matched.map(skill => skill.matched_variant) },
    };
  }
  const combined = documents.letter
    ? evaluateDocuments({ ...input, documents: { cv: cvText, letter: preparedText(documents.letter, false) } })
    : resume;
  if (!combined.ok) throw new Error(combined.message);
  return { documents, report: combined.report, resumeReport: resume.report.documents.cv! };
}
