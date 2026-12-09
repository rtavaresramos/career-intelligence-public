import rules from './ruleset.v1.json' with { type: 'json' };
import { language, normalize, readDocument, words, type TextLine } from './normalizer.ts';
import { matchSkills, requirements } from './skill-matcher.ts';
import { evaluateCrossCheck, evaluateDocumentHygieneIssues } from './cross-check.ts';
import type { ChecklistItem, DimensionId, DimensionScore, DocumentKind, DocumentReport, DocumentSource, GraderInput, GraderOutcome } from './schema.ts';
import { PDF_LIMITS } from '../pdf/contract.ts';

export function roundScore(total: number) {
  // Normalize binary rounding noise before converting to decimal half-up.
  return Math.round(Number((total * 100).toPrecision(13))) / 100;
}
export function bandFor(total: number) {
  return rules.bands.find(({ threshold }) => total >= threshold)?.label ?? null;
}
export function combineScores(cv: number, letter: number) {
  return (rules.combined.cv * cv + rules.combined.letter * letter) / 100;
}
export function rescaleTextStructure(textScore: number) {
  return textScore * rules.structure.maxPoints / rules.structure.textSubtotal;
}

const resumeAction = /^(?:built|created|developed|implemented|delivered|improved|reduced|increased|led|designed|managed|launched|optimized|migrated|automated|achieved|scaled|construi|criei|desenvolvi|implementei|entreguei|melhorei|reduzi|aumentei|liderei|projetei|geri|lancei|otimizei|migrei|automatizei|alcancei|gerenciei|coorden[eo]i)\b/i;
const listMarker = /^(?:[-*•–]|\d+[.)])\s+/;
const metric = /\b\d+(?:[,.]\d+)?(?:\s*[%x×]|\+?\s+(?:language(?: and regional)? variants|analytics touchpoints|teams|markets|languages|users|usuarios|clients|clientes|hours|horas|seconds|segundos|ms|dias|days|milhoes|million|tasks|tarefas)\b)|(?:R\$|\$|€)\s*\d/iu;

function hasResumeMetric(text: string): boolean {
  return metric.test(normalize(text));
}

function scoreDocument(text: string, kind: DocumentKind, source: DocumentSource, jd: string, role?: string, company?: string): { report: DocumentReport; raw: number; lines: TextLine[] } {
  const { lines, sections, contact } = readDocument(text);
  const { requirements: needed, uncatalogedTerms } = requirements(jd);
  const { matched, missingFromDocument } = matchSkills(needed, lines);
  const checklist: ChecklistItem[] = [];
  function check(dimension: DimensionId, id: string, points: number, maximum: number, observed: string, threshold: string, remediation: string, applicable = true) {
    checklist.push({ id, dimension, status: !applicable ? 'not_applicable' : points === maximum ? 'pass' : 'review', observed, threshold, remediation: applicable && points !== maximum ? remediation : null, evidence: [] });
    return points;
  }
  const isLetter = kind === 'letter';
  const cleanText = lines.map(({ text }) => text).join('\n');
  const jdLanguage = language(jd);
  const contextSections = new Set(['experience', 'projects', 'evidence']);
  const contextRatio = matched.length
    ? matched.filter(entry =>
        contextSections.has(entry.section) || (isLetter && words(entry.excerpt).length >= 8),
      ).length / matched.length
    : 0;
  const totalWeight = needed.reduce((sum, entry) => sum + rules.requirementWeights[entry.jdPriority], 0);
  const hitWeight = matched.reduce((sum, entry) => sum + rules.requirementWeights[entry.jdPriority], 0);
  const jdTitle = jd.split(/\r?\n/, 1)[0].trim();
  const inferredRole = jdTitle.length <= 80 && !/[.!?]/.test(jdTitle) ? jdTitle : '';
  const roleWords = words(normalize(role ?? inferredRole)).filter(term => term.length > 2 && !['senior', 'junior', 'pleno', 'staff'].includes(term));
  const candidateWords = new Set(words(normalize(cleanText)));
  const covered = totalWeight ? 25 * hitWeight / totalWeight : 0;
  const relevance = check('jd_relevance', 'jd_weighted_coverage', covered, 25, `${matched.length} of ${needed.length} requirements found`, 'Required requirements count double', 'Check missing requirements and include only real skills.', totalWeight > 0)
    + check('jd_relevance', 'jd_usage_context', contextRatio >= 0.6 ? 5 : 0, 5, `${Math.round(contextRatio * 100)}% with usage context`, 'At least 60%', 'Contextualize skills in experiences or projects.', totalWeight > 0)
    + check('jd_relevance', 'jd_language', jdLanguage !== 'unknown' && language(cleanText) === jdLanguage ? 3 : 0, 3, 'Language comparison', 'Same language as description', 'Check the language requested by the job.')
    + check('jd_relevance', 'jd_role', roleWords.length > 0 && roleWords.every(word => candidateWords.has(word)) ? 2 : 0, 2, 'Title comparison', 'Matching title or domain', 'Highlight a target role compatible with your experience.', roleWords.length > 0);

  const bullets = lines.map(({ text }) => text).filter(line => listMarker.test(line)).map(line => line.replace(listMarker, ''));
  const wordCount = words(text).length;
  const [min, max] = rules.length[kind];
  let impact: number;
  let textStructure: number;
  let metricEvidence: string[];

  if (isLetter) {
    const paragraphs = text
      .split(/\r?\n[\t ]*\r?\n+/u)
      .map(block => block.replace(/\s+/g, ' ').trim())
      .filter(Boolean);
    const bodyParagraphs = paragraphs.filter(paragraph => words(paragraph).length >= 15);
    const letterMetricPattern = /\b\d+(?:[.,]\d+)?(?:\s*[%x×]|\+?\s+(?:years?|anos?|weeks?|semanas?|months?|meses?|days?|dias?|language(?: and regional)? variants|analytics touchpoints|teams|markets|languages|users|usuarios|clients|clientes|hours|horas|commits?|repos?(?:itories)?)\b)|(?:R\$|\$|€)\s*\d/giu;
    const letterMetricHits = bodyParagraphs.flatMap(paragraph => paragraph.match(letterMetricPattern) ?? []);
    const letterActionPattern = /\b(?:led|co-led|built|created|developed|implemented|delivered|improved|reduced|increased|designed|architected|managed|launched|optimized|migrated|automated|pioneered|shipped|scaled|owned|drove|liderei|construi|criei|desenvolvi|implementei|entreguei|melhorei|reduzi|otimizei|automatizei)\b/iu;
    const actionParagraphs = bodyParagraphs.filter(paragraph => letterActionPattern.test(normalize(paragraph)));
    const readableParagraphs = bodyParagraphs.length >= 2
      && bodyParagraphs.length <= 5
      && bodyParagraphs.every(paragraph => { const count = words(paragraph).length; return count >= 20 && count <= 120; });
    const normCompany = company ? normalize(company) : '';
    const hasTargetAlignment = (normCompany ? normalize(cleanText).includes(normCompany) : roleWords.length > 0 && roleWords.every(word => candidateWords.has(word)))
      && /\b(?:opportunity|discuss|contribute|available|conversation|interview|forward to|disponivel|conversar|contribuir|oportunidade)\b/iu.test(normalize(cleanText));

    impact = check('impact_experience', 'impact_quantified_metrics', letterMetricHits.length >= 2 ? 12 : letterMetricHits.length === 1 ? 8 : 0, 12, `${letterMetricHits.length} quantified outcomes in body`, 'At least 2 measurable results', 'Include concrete numbers (years, scope, delivery speed, or scale).')
      + check('impact_experience', 'impact_action_verbs', actionParagraphs.length >= 2 ? 4 : actionParagraphs.length === 1 ? 2 : 0, 4, `${actionParagraphs.length} paragraphs with ownership verbs`, 'At least 2 paragraphs', 'Highlight concrete ownership with action verbs (led, built, delivered, shipped).')
      + check('impact_experience', 'impact_bullet_length', readableParagraphs ? 4 : 0, 4, `${bodyParagraphs.length} body paragraphs`, '2 to 5 concise paragraphs (20 to 120 words)', 'Keep the letter structured in 2 to 5 focused paragraphs.')
      + check('impact_experience', 'impact_chronology', hasTargetAlignment ? 5 : 0, 5, hasTargetAlignment ? 'Target company and closing CTA present' : 'Missing target alignment or closing CTA', 'Mention target company and clear next step', 'Connect your experience to the target company and close with availability/next step.');

    const letterParts = [
      /^(?:dear|hello|hi|prezad[oa]s?|olá|sehr geehrte|hallo|à equipe|a equipe)\b/im.test(text),
      /^(?:\*\*)?(?:application for|subject:|re:|betreff:|candidatura|bewerbung)\b/im.test(text)
        || /\b(?:writing to apply|applying for|interest in the|candidatura|vaga)\b/i.test(text),
      bodyParagraphs.length >= 2,
      /^(?:kind regards|best regards|warm regards|sincerely|yours sincerely|yours faithfully|mit freundlichen grüßen|viele grüße|atenciosamente|cordialmente|regards),?$/im.test(text),
    ].filter(Boolean).length;

    textStructure = check('structure_ats', 'structure_sections', 1.5 * letterParts, 6, `${letterParts} of 4 letter parts`, 'Salutation, subject/opening, body evidence, and closing', 'Include a clear subject/opening, 2+ evidence paragraphs, and sign-off.')
      + check('structure_ats', 'structure_length', wordCount >= min && wordCount <= max ? 5 : 0, 5, `${wordCount} words`, `${min} to ${max} words`, 'Keep cover letter concise (180 to 450 words).')
      + check('structure_ats', 'structure_readable_text', cleanText ? 4 : 0, 4, cleanText ? 'Readable text' : 'No evaluable text', 'Selectable text with linear reading', 'Paste the text version of the document.');
    metricEvidence = bodyParagraphs.filter(paragraph => letterMetricPattern.test(paragraph)).slice(0, 3).map(line => line.slice(0, 200));
  } else {
    const ratio = (condition: (line: string) => boolean) => bullets.length ? bullets.filter(condition).length / bullets.length : 0;
    const metrics = ratio(hasResumeMetric);
    const verbs = ratio(line => resumeAction.test(normalize(line)));
    const bulletSize = ratio(line => { const count = words(line).length; return count >= 8 && count <= 30; });
    const starts = lines
      .filter(line => line.section === 'experience' && !listMarker.test(line.text))
      .map(({ text }) => Number(text.match(/\b(?:19|20)\d{2}\b/)?.[0]))
      .filter(Number.isFinite);
    const chronological = starts.length > 0 && starts.every((start, i) => i === 0 || start <= starts[i - 1]);
    impact = check('impact_experience', 'impact_quantified_metrics', metrics >= 0.4 ? 12 : metrics >= 0.2 ? 8 : metrics > 0 ? 4 : 0, 12, `${Math.round(metrics*100)}% of items with metrics`, 'At least 40% for maximum score', 'Include measured results where data exists.')
      + check('impact_experience', 'impact_action_verbs', verbs >= 0.6 ? 4 : 0, 4, `${Math.round(verbs*100)}% with action verbs`, 'At least 60%', 'Start items with verbs describing your contribution.')
      + check('impact_experience', 'impact_bullet_length', bulletSize >= 0.7 ? 4 : 0, 4, `${Math.round(bulletSize*100)}% of items with 8 to 30 words`, 'At least 70%', 'Split long items and add context to short ones.')
      + check('impact_experience', 'impact_chronology', chronological ? 5 : 0, 5, chronological ? 'Experiences in order' : 'Order not identified', 'Most recent first, with readable dates', 'Include dates and order experiences from most recent to oldest.');

    const essential = (['summary', 'experience', 'education', 'skills'] as const).filter(section => sections.has(section));
    textStructure = check('structure_ats', 'structure_sections', 1.5 * essential.length, 6, `${essential.length} of 4 sections`, 'Summary, Experience, Education, and Skills', 'Use clear section titles.')
      + check('structure_ats', 'structure_length', wordCount >= min && wordCount <= max ? 5 : 0, 5, `${wordCount} words`, `${min} to ${max} words`, 'Review the length of the document.')
      + check('structure_ats', 'structure_readable_text', cleanText ? 4 : 0, 4, cleanText ? 'Readable text' : 'No evaluable text', 'Selectable text with linear reading', 'Paste the text version of the document.');
    metricEvidence = bullets.filter(hasResumeMetric).slice(0, 3).map(line => line.slice(0, 200));
  }
  check('structure_ats','structure_pdf_visual',0,5,source === 'pdf' ? 'Text extracted from PDF' : 'Pasted text','File appearance was not evaluated','',false);
  const contactPoints = check('contact_completeness', 'contact_fields', (contact.hasName ? 2 : 0) + (contact.hasValidEmail ? 3 : 0) + (contact.hasPhoneOrProfessionalLink ? 3 : 0) + (contact.hasLocationOrRemote ? 2 : 0), 10, `${Object.values(contact).filter(Boolean).length} of 4 recognized fields`, 'Name, email, phone or professional link, and location', 'Check that contact details in the document are complete.');

  const allWords = words(cleanText).filter(word => word.length > 1);
  const upperRatio = allWords.filter(word => /\p{Lu}/u.test(word) && word === word.toUpperCase() && !/^(ATS|SQL|CSS|HTML|AWS|API|CV|PDF|TS|JS|CI|CD|REST|UX|UI|BFF|GCP|EN|PT|BR)$/.test(word)).length / Math.max(allWords.length, 1);
  const contexts = new Map<string, { count: number; lines: Set<string> }>();
  for (const {text: line} of lines) for (const word of words(normalize(line)).filter(word => word.length > 2 && !/^(que|com|para|uma|dos|das|the|for|and|with|from|por|nas|nos|your|mais)$/.test(word))) {
    const item = contexts.get(word) ?? { count: 0, lines: new Set<string>() };
    item.count++;
    item.lines.add(line);
    contexts.set(word,item);
  }
  const repeated = [...contexts.values()].some(({count, lines}) => count > 8 && lines.size < 3);
  const hygieneIssues = evaluateDocumentHygieneIssues(lines, company);
  const hygiene = check('hygiene_consistency','hygiene_placeholders',hygieneIssues.ok ? 4 : 0,4,'Text and company check','No pending markers and consistent company','Remove example fields and check the company name.')
    + check('hygiene_consistency','hygiene_typography',!/[ \t]{2,}/.test(cleanText) && upperRatio <= 0.15 ? 4 : 0,4,'Spacing and capitalization check','No duplicate spaces and up to 15% uppercase','Review formatting and capitalization.')
    + check('hygiene_consistency','hygiene_repetition',repeated ? 0 : 2,2,'Repetition check','Up to 8 occurrences per term without varied contexts','Remove repetitions that add no context.');
  const points = [relevance, impact, rescaleTextStructure(textStructure), contactPoints, hygiene];
  const dimensions = rules.dimensions.map((dimension, index): DimensionScore => ({ ...dimension, id: dimension.id as DimensionId, points: points[index] }));
  const evidenceByCheck = new Map([
    ['jd_weighted_coverage', matched.slice(0, 3).map(item => item.excerpt)],
    ['impact_quantified_metrics', metricEvidence],
    ['hygiene_placeholders', hygieneIssues.evidence],
  ]);
  for (const item of checklist) {
    item.evidence = (evidenceByCheck.get(item.id) ?? []).map(excerpt => ({ source: kind, excerpt }));
  }
  const raw = points.reduce((sum, item) => sum + item, 0);
  const overall = totalWeight && cleanText ? roundScore(raw) : null;
  const warnings = ['PDF appearance was not evaluated. The structure score was adjusted for text.'];
  if (jd.length < rules.jobDescription.warnBelow) warnings.push('Short description may reduce requirements found, but you can continue the analysis.');
  if (!totalWeight) warnings.push('We did not find requirements the tool recognizes in the description. See What to review to check structure and clarity.');
  if (!cleanText) warnings.push(source === 'pdf' && !text
    ? 'The PDF does not contain selectable text. Paste the document text to complete the analysis.'
    : 'The document does not contain enough text to evaluate.');
  return { raw, lines, report: {
    input: { documentType: kind, sourceKind: source, jdLanguage, jdCharCount: jd.length },
    status: overall === null ? 'partial' : 'complete',
    contact_metadata: contact,
    document_diagnostics: { wordCount, bulletCount: bullets.length, extractionQuality: source === 'pdf' ? (text ? 'pdf_extracted' : 'pdf_without_text') : 'text_input', warnings },
    skills_and_requirements: { matched, missingFromDocument, uncatalogedTerms },
    checklist,
    score: { overall, band: overall === null ? null : bandFor(overall), rounding:'half_up_2dp', dimensions },
  }};
}

export function evaluateDocuments(input: GraderInput): GraderOutcome {
  const jd = input.jobDescription.trim();
  if (jd.length < rules.jobDescription.minimum) return { ok: false, field: 'jobDescription', message: `Paste a description with at least ${rules.jobDescription.minimum} characters.` };
  if (jd.length > rules.jobDescription.maximum) return { ok: false, field: 'jobDescription', message: `The job description exceeds the limit of ${rules.jobDescription.maximum.toLocaleString('en-US')} characters.` };
  const documents: Partial<Record<DocumentKind, DocumentReport>> = {};
  const raw: Partial<Record<DocumentKind, number>> = {};
  const docLines: Partial<Record<DocumentKind, TextLine[]>> = {};
  for (const kind of ['cv', 'letter'] as const) {
    const value = input.documents[kind];
    if (value === undefined) continue;
    const text = value.trim();
    const source = input.sources?.[kind] === 'pdf' ? 'pdf' : 'text';
    if (source === 'pdf' ? text.length > PDF_LIMITS.characters : (!text || text.length > rules.documentMaximum)) {
      return { ok: false, field: kind, message: source === 'pdf' ? 'The PDF exceeds the limit of 250,000 characters.' : 'Provide document text up to 50,000 characters.' };
    }
    const result = scoreDocument(text, kind, source, jd, input.role, input.company);
    documents[kind] = result.report;
    raw[kind] = result.raw;
    docLines[kind] = result.lines;
  }
  const first = documents.cv ?? documents.letter;
  if (!first) return { ok:false, field:'documents', message:'Choose a saved version or paste the resume or cover letter text.' };
  const cv = documents.cv;
  const letter = documents.letter;
  const combined = Boolean(cv && letter);
  let crossChecks: ChecklistItem[] | undefined;
  if (combined && docLines.cv && docLines.letter) {
    const cross = evaluateCrossCheck({ cvLines: docLines.cv, letterLines: docLines.letter, targetCompany: input.company });
    crossChecks = [cross.item];
    if (cross.status === 'review') {
      for (const kind of cross.penalizeDocs) {
        const doc = documents[kind]!;
        const hygieneDim = doc.score.dimensions.find(dim => dim.id === 'hygiene_consistency');
        const placeholderCheck = doc.checklist.find(item => item.id === 'hygiene_placeholders');
        if (hygieneDim && placeholderCheck?.status === 'pass') {
          const deduction = Math.min(4, hygieneDim.points);
          hygieneDim.points -= deduction;
          raw[kind] = (raw[kind] ?? 0) - deduction;
          if (doc.score.overall !== null) {
            doc.score.overall = roundScore(raw[kind]!);
            doc.score.band = bandFor(doc.score.overall);
          }
        }
        doc.checklist.push(cross.item);
      }
    }
  }
  const complete = first.status === 'complete' && (!combined || letter?.status === 'complete');
  const overall = complete ? roundScore(combined ? combineScores(raw.cv!, raw.letter!) : (raw.cv ?? raw.letter!)) : null;
  const dimensions = cv && letter ? (complete ? cv.score.dimensions.map((dimension, index) => ({ ...dimension, points: combineScores(dimension.points, letter.score.dimensions[index].points) })) : []) : first.score.dimensions;
  return { ok: true, report: { schemaVersion: rules.schemaVersion, rubric_version: rules.rubric_version, taxonomyVersion: rules.taxonomyVersion, engine: { mode:'deterministic', aiAssistEnabled:false }, status: complete ? 'complete' : 'partial', documents, ...(crossChecks ? { crossChecks } : {}), score: { overall, band: overall === null ? null : bandFor(overall), rounding: 'half_up_2dp', combinedFormula: combined && complete ? '0.75 × CV + 0.25 × carta' : null, dimensions }, aiAugmentation: null } };
}
