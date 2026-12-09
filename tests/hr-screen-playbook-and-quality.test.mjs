import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { SqliteStorageRepository } from '../server/db.mjs';
import {
  computeThreeStarFocus,
  detectAiCliches,
  detectInternalJargon,
  detectRoleTrackDrift,
  detectTemplateLeaks,
  evaluateApplicationQuality,
  evaluateKeywordCoverage,
  findRepeatCompanyApplications,
} from '../src/domain/application-quality-checks.ts';
import { buildPreparedFilename } from '../src/domain/prepared-downloads.ts';
import {
  buildSalaryScript,
  generateHrScreenPlaybook,
  rankEvidenceForJob,
} from '../src/domain/hr-screen-playbook.ts';

const sampleProfileState = {
  profile: {
    experience: '5+ years TypeScript, React, Vue 3, Node.js',
    education: 'B.Sc. Information Systems',
    courses: '',
    languages: 'English C1, German B1',
    skills: 'TypeScript, React, Node.js, OpenAI API',
    targetRole: 'AI-Native Software Engineer',
    targetRoles: ['AI-Native Software Engineer', 'AI Product Engineer'],
    salaryRange: '',
    locationFilter: '',
    noticePeriod: 'Available from January 1, 2027 (clean operational departure).',
    workPreference: { location: 'Berlin', modalities: ['remoto', 'hibrido'] },
    salaryPreference: { minimum: '68000', maximum: '80000', currency: 'EUR', period: 'year' },
  },
  evidence: [
    {
      id: 'ev-ai',
      text: 'AI Agent Governance & Local LLMs\nBuilt reusable AI workflow skills and ran local Ollama/Qwen models to cut token costs.',
      single: true,
    },
    {
      id: 'ev-i18n',
      text: 'Multilingual B2B Messaging across 21 Languages\nLed Message Center Upgrade in Vue 3, Nuxt 3, and TypeScript.',
      single: true,
    },
  ],
};

test('buildPreparedFilename combines document type, user name, and job title/company', () => {
  const cvName = buildPreparedFilename(
    { kind: 'cv', title: 'Resume', parts: [{ text: 'Alex Example\nBerlin', origin: 'v2', referenceId: '1' }] },
    'pdf',
    { role: 'Senior AI Engineer (Full-Stack)', company: 'Nordic Labs' },
  );
  assert.equal(cvName, 'Resume - Alex Example - Senior AI Engineer (Full-Stack) (Nordic Labs).pdf');

  const letterName = buildPreparedFilename(
    { kind: 'letter', title: 'Cover letter', parts: [{ text: 'Alex Example\nBerlin', origin: 'v1', referenceId: '2' }] },
    'pdf',
    { role: 'Product Engineer (m/f/d)', company: 'Acme Cloud' },
  );
  assert.equal(letterName, 'Cover Letter - Alex Example - Product Engineer (m f d) (Acme Cloud).pdf');
});

test('rankEvidenceForJob prioritizes domain-matched RAG chunks', () => {
  const ranked = rankEvidenceForJob(
    {
      company: 'SearchApi',
      role: 'AI Loop Engineer',
      location: 'Germany (Remote)',
      jobDescription: 'Build autonomous AI agent loops using OpenAI Agents SDK, MCP servers, and TypeScript.',
    },
    sampleProfileState.evidence,
    2,
  );
  assert.equal(ranked.length, 2);
  assert.equal(ranked[0].id, 'ev-ai');
  assert.ok(ranked[0].score > ranked[1].score);
});

test('buildSalaryScript applies +10% buffer and detects published salary', () => {
  const noSalary = buildSalaryScript('TypeScript & React role in Berlin', sampleProfileState, 10);
  assert.equal(noSalary.jdMentionsSalary, false);
  assert.equal(noSalary.bufferedMin, 75000);
  assert.equal(noSalary.bufferedMax, 85000);
  assert.match(noSalary.rangeScript, /€75,000 to €85,000/);

  const withSalary = buildSalaryScript('Salary: €80,000 - €95,000 in Berlin', sampleProfileState, 10);
  assert.equal(withSalary.jdMentionsSalary, true);
});

test('generateHrScreenPlaybook builds tailored ARCH, notice, and closing questions', () => {
  const playbook = generateHrScreenPlaybook(
    {
      company: 'Overfly',
      role: 'Senior Full Stack & AI Engineer',
      location: 'Berlin (Hybrid)',
      jobDescription: 'TypeScript, React, Node.js, OpenAI API, LangChain, Tailwind CSS.',
    },
    sampleProfileState,
  );
  assert.equal(playbook.source, 'deterministic');
  assert.match(playbook.arch.hook, /Overfly/);
  assert.match(playbook.noticePeriodScript, /January 1, 2027/);
  assert.equal(playbook.closingQuestions.recruiter.length, 3);
  assert.equal(playbook.closingQuestions.hiringManager.length, 3);
  assert.equal(playbook.matchedEvidence[0].id, 'ev-ai');
});

test('application quality checks detect AI cliches, repeat companies, 3-star focus, and keywords', () => {
  assert.deepEqual(
    detectAiCliches('I want to delve into a vibrant realm and seamlessly embark on this role.'),
    ['delve', 'realm', 'vibrant', 'embark', 'seamlessly'],
  );

  const coverage = evaluateKeywordCoverage(
    'Experienced in TypeScript, React, Node.js, and OpenAI API.',
    'Looking for TypeScript, React, Node.js, OpenAI, and PostgreSQL experience.',
  );
  assert.ok(coverage.covered.includes('TypeScript'));
  assert.ok(coverage.missing.includes('PostgreSQL'));

  const repeats = findRepeatCompanyApplications(
    { id: 'job-1', company: 'Overfly GmbH' },
    [
      { id: 'job-1', company: 'Overfly GmbH', role: 'AI Eng', jobDescription: 'x', status: 'Para avaliar', createdAt: '2026-12-01', updatedAt: '2026-12-01', statusEvents: [] },
      { id: 'job-2', company: 'Overfly', role: 'Frontend Eng', jobDescription: 'x', status: 'Rejeitada', createdAt: '2026-10-01', updatedAt: '2026-10-01', statusEvents: [] },
    ],
    [{ company: 'Overfly GmbH', count: 1, roles: ['Senior Full Stack & AI Engineer'] }],
  );
  assert.equal(repeats.length, 2);
  assert.equal(repeats[0].id, 'job-2');
  assert.equal(repeats[1].status, 'Histórico (Drive)');

  assert.ok(detectTemplateLeaks('Target role: Senior Eng. Strong fit for your focus is a clear match.').length >= 2);
  assert.deepEqual(detectInternalJargon('Led 17-phase rollout in Sprint 42 tracked under ENG-847.'), [
    'Internal ticket ID',
    'Internal sprint / epic reference',
    'Internal phase codename',
  ]);
  assert.ok(detectRoleTrackDrift({ role: 'Technical Project Manager (TPM)', jobDescription: '' }).length > 0);
  assert.equal(detectRoleTrackDrift({ role: 'Senior AI Product Engineer', jobDescription: '' }).length, 0);

  const focus = computeThreeStarFocus([
    { status: 'Para avaliar', excitementRating: 3 },
    { status: 'Em preparo', excitementRating: 3 },
    { status: 'Para avaliar', excitementRating: 2 },
    { status: 'Rejeitada', excitementRating: 1 },
  ]);
  assert.equal(focus.threeStarActive, 2);
  assert.equal(focus.ratedActive, 3);
  assert.equal(focus.threeStarPct, 67);

  const report = evaluateApplicationQuality(
    {
      role: 'Senior AI Engineer',
      location: 'Berlin, Germany',
      jobDescription: 'Senior AI Engineer in Berlin using TypeScript, React, Node.js, OpenAI API.',
      status: 'Aplicado',
      appliedAt: '2026-12-01T10:00:00.000Z',
    },
    'TypeScript React Node.js OpenAI API',
    null,
    Date.parse('2026-12-06T10:00:00.000Z'),
  );
  assert.equal(report.germanAnschreibenRecommended, true);
  assert.equal(report.followUpDue, true);
  assert.equal(report.daysSinceApplied, 5);
});

test('SqliteStorageRepository persists excitementRating and auto-generates playbook on Em preparo', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'ci-playbook-test-'));
  const repo = new SqliteStorageRepository({ dataDir: dir });
  try {
    repo.profiles.change({
      type: 'save',
      profile: sampleProfileState.profile,
      evidence: sampleProfileState.evidence[0].text,
    });

    const created = repo.createApplication({
      company: 'CHAPTR',
      role: 'Senior AI Engineer (Full-Stack)',
      jobDescription: 'Build AI-native products with React, TypeScript, and LLM integration in Berlin.',
      location: 'Berlin (Remote)',
      excitementRating: 3,
    });
    assert.equal(created.excitementRating, 3);
    assert.equal(created.hrScreenPlaybook, null);

    const inPrep = repo.moveApplicationStatus(created.id, { toStatus: 'Em preparo' });
    assert.equal(inPrep.status, 'Em preparo');
    assert.ok(inPrep.hrScreenPlaybook);
    assert.match(inPrep.hrScreenPlaybook.arch.hook, /CHAPTR/);
    assert.equal(inPrep.hrScreenPlaybook.matchedEvidence.length, 1);

    const edited = repo.updateApplication(created.id, {
      excitementRating: 2,
      hrScreenPlaybook: {
        ...inPrep.hrScreenPlaybook,
        source: 'manual',
        noticePeriodScript: 'Custom notice script',
      },
    });
    assert.equal(edited.excitementRating, 2);
    assert.equal(edited.hrScreenPlaybook?.source, 'manual');
    assert.equal(edited.hrScreenPlaybook?.noticePeriodScript, 'Custom notice script');
  } finally {
    repo.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('cover letter layout mirrors CV letterhead with rule, recipient/date row, and fair letter grading', async () => {
  const { buildLetterLayout } = await import('../src/domain/curriculum-layout.ts');
  const { paginateCv } = await import('../src/domain/pdf/cv-pagination.ts');
  const { evaluateDocuments } = await import('../src/domain/grader/scorer.ts');

  const letterText = [
    'Alex Example',
    'Berlin, Germany | alex@example.test | linkedin.com/in/alex | github.com/alex',
    '',
    'TargetCo',
    'Hiring Team',
    '8 December 2026',
    'Application for AI Product Engineer',
    '',
    'Dear Hiring Team,',
    '',
    'I am writing to apply for the AI Product Engineer position at TargetCo. With 5+ years of production experience building B2B web platforms, SaaS products, and AI-assisted workflows in TypeScript, Node.js, React, Next.js, and Astro, I focus on turning ambiguous product requirements into reliable, measurable software.',
    '',
    'At Previous Labs GmbH in Berlin, I served as technical lead for a core platform upgrade, aligning web, backend, mobile, product, and design teams to ship accessible interfaces across 21+ language variants with automated CI/CD release quality. I also co-led frontend and BFF integration for an AI-assisted B2B request workflow, scoping a 54-day PRD into a shippable 4-week MVP.',
    '',
    'Beyond feature delivery, I introduced disciplined AI-assisted engineering workflows across 6 frontend repositories, creating a reusable cross-team delivery skill and local LLM automation that reduced recurring token costs while preserving deterministic test coverage.',
    '',
    'My current role at Previous Labs concludes on December 31, 2026 due to operational restructuring, making me available to start immediately from January 1, 2027. I would welcome the opportunity to discuss how I can contribute to TargetCo.',
    '',
    'Kind regards,',
    'Alex Example',
  ].join('\n');

  const layout = buildLetterLayout(letterText);
  assert.equal(layout.isLetter, true);
  const pagination = paginateCv(layout);
  assert.ok(pagination.ops.some((op) => op.kind === 'rule'), 'expected letterhead divider rule');
  assert.ok(pagination.runs.some((run) => run.kind === 'entry-meta' && run.align === 'right' && run.text === '8 December 2026'));

  const jd = 'AI Product Engineer at TargetCo. We are looking for a strong TypeScript, React, and Node.js engineer to ship AI-assisted workflows and B2B platforms in Berlin.';
  const outcome = evaluateDocuments({
    jobDescription: jd,
    company: 'TargetCo',
    role: 'AI Product Engineer',
    documents: { letter: letterText },
  });
  assert.equal(outcome.ok, true);
  const letterReport = outcome.report.documents.letter;
  assert.ok(letterReport);
  const impact = letterReport.score.dimensions.find((d) => d.id === 'impact_experience')?.points ?? 0;
  const structure = letterReport.score.dimensions.find((d) => d.id === 'structure_ats')?.points ?? 0;
  const hygiene = letterReport.score.dimensions.find((d) => d.id === 'hygiene_consistency')?.points ?? 0;
  assert.ok(impact >= 20, `expected letter impact >= 20, got ${impact}`);
  assert.ok(structure >= 15, `expected letter structure >= 15, got ${structure}`);
  assert.equal(hygiene, 10, 'current role at Previous Labs must not trigger wrong-company penalty');
});

test('duplicate job blocker prevents adding the same LinkedIn job URL or company+role twice', async () => {
  const { findDuplicateJob, normalizeJobUrl } = await import('../src/domain/duplicate-job.ts');

  assert.equal(
    normalizeJobUrl('https://www.linkedin.com/jobs/view/4497409458/?trk=public_jobs_topcard-title'),
    'linkedin:job:4497409458',
  );
  assert.equal(
    normalizeJobUrl('https://www.linkedin.com/jobs/collections/recommended/?currentJobId=4497409458'),
    'linkedin:job:4497409458',
  );

  const dir = mkdtempSync(path.join(tmpdir(), 'ci-dup-test-'));
  const repo = new SqliteStorageRepository({ dataDir: dir });
  try {
    const first = repo.createApplication({
      company: 'Acme Solutions GmbH',
      role: 'Senior AI Engineer',
      sourceUrl: 'https://www.linkedin.com/jobs/view/4497409458/',
      jobDescription: 'Build production LLM and agentic workflows in Germany with TypeScript and Python.',
    });
    assert.ok(first.id);

    assert.ok(findDuplicateJob({ sourceUrl: 'https://www.linkedin.com/jobs/view/4497409458/?trk=abc' }, [first]));

    assert.throws(
      () => repo.createApplication({
        company: 'Acme Solutions GmbH',
        role: 'AI Engineer',
        sourceUrl: 'https://www.linkedin.com/jobs/collections/recommended/?currentJobId=4497409458',
        jobDescription: 'Duplicate LinkedIn ID should be blocked.',
      }),
      (err) => err.code === 'DUPLICATE_JOB' && err.status === 409,
    );

    assert.throws(
      () => repo.createApplication({
        company: 'acme solutions gmbh',
        role: '  senior ai engineer ',
        jobDescription: 'Same company and role without URL should also be blocked.',
      }),
      (err) => err.code === 'DUPLICATE_JOB' && err.status === 409,
    );
  } finally {
    repo.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('summarizeJobDescriptionDeterministic extracts structured TL;DR, responsibilities, requirements, and watchouts', async () => {
  const { summarizeJobDescriptionDeterministic } = await import('../src/domain/jd-summary.ts');
  const summary = summarizeJobDescriptionDeterministic({
    company: 'Acme Solutions GmbH',
    role: 'Senior AI Engineer',
    location: 'Germany (Remote / Hybrid)',
    jobDescription: [
      'About The Role',
      'As Senior AI Engineer, you will build dependable AI systems in production across enterprise customers.',
      '',
      'Responsibilities',
      '- Design and build agentic workflows for real business processes.',
      '- Operate open models on dedicated GPU infrastructure with regression tests.',
      '',
      'Qualifications',
      '- Strong Python and TypeScript skills with Docker, Kubernetes, and SQL.',
      '- Professional German proficiency at C1/C2 level and English proficiency at B2 level.',
      '',
      'Equal Opportunity',
      'We are an equal opportunity employer regardless of race or gender identity.',
    ].join('\n'),
  });

  assert.match(summary, /Overview/);
  assert.match(summary, /Core responsibilities/);
  assert.match(summary, /Must-have skills & requirements/);
  assert.match(summary, /Logistics & watchouts/);
  assert.match(summary, /German proficiency at C1\/C2/);
  assert.doesNotMatch(summary, /equal opportunity employer/i);
});

test('extractHiringContactFromJd and buildOutreachDraft build personalized post-apply outreach', async () => {
  const { extractHiringContactFromJd, buildOutreachDraft } = await import('../src/domain/hiring-contact.ts');

  const contact = extractHiringContactFromJd(
    'Contact: Anna Weber (https://www.linkedin.com/in/anna-weber-recruiting) or anna@example.de for questions.',
  );
  assert.equal(contact?.name, 'Anna Weber');
  assert.equal(contact?.linkedinUrl, 'https://www.linkedin.com/in/anna-weber-recruiting');
  assert.equal(contact?.email, 'anna@example.de');

  const draft = buildOutreachDraft(
    { company: 'Example GmbH', role: 'AI Product Engineer 🇪🇺', appliedAt: new Date().toISOString() },
    contact,
    { targetRole: 'AI Product Engineer', noticePeriod: 'January 1, 2027' },
  );
  assert.match(draft, /^Hi Anna,/);
  assert.match(draft, /AI Product Engineer role at Example/);
  assert.ok(draft.length <= 200, `expected LinkedIn note <= 200 chars, got ${draft.length}`);
  assert.doesNotMatch(draft, /🇪🇺/);
});

test('interview question bank tailors questions by industry, stack, and stage, and shuffles variants', async () => {
  const { selectTailoredClosingQuestions } = await import('../src/domain/interview-question-bank.ts');

  const energyAi = selectTailoredClosingQuestions({
    company: 'ista — Berlin, Germany | LinkedIn Jobs',
    role: 'Senior Software Engineer AI (m/w/d) at ista — Berlin, Germany | LinkedIn Jobs',
    location: 'Berlin, Germany',
    jobDescription: 'Build AI and LLM workflows for energy metering and sustainable building IoT systems in Python and TypeScript.',
  });

  const fintech = selectTailoredClosingQuestions({
    company: 'LedgerFlow GmbH',
    role: 'Senior Product Engineer (TypeScript / React)',
    location: 'Berlin (Remote)',
    jobDescription: 'Seed stage fintech building GDPR-compliant automated accounting and payment billing workflows in TypeScript and React.',
  });

  assert.equal(energyAi.recruiter.length, 3);
  assert.equal(energyAi.hiringManager.length, 3);
  assert.ok(energyAi.signalLabels.includes('AI / LLM'));
  assert.ok(energyAi.signalLabels.includes('Energy & Climate'));
  assert.ok(energyAi.hiringManager.every((q) => !q.includes('LinkedIn Jobs')));
  assert.notDeepEqual(energyAi.hiringManager, fintech.hiringManager);

  const shuffled = selectTailoredClosingQuestions(
    {
      company: 'ista',
      role: 'Senior Software Engineer AI',
      location: 'Berlin',
      jobDescription: 'Build AI and LLM workflows for energy metering and sustainable building IoT systems in Python and TypeScript.',
    },
    { variantOffset: 1 },
  );
  assert.notDeepEqual(shuffled.hiringManager, energyAi.hiringManager);
});
