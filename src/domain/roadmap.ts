import { AI_TRANSITION_MILESTONES } from './ai-field-guide.ts';

export type RoadmapPhaseId = 'phase-1' | 'phase-2' | 'phase-3';

export type RoadmapTag =
  | 'Portfolio'
  | 'GitHub'
  | 'LinkedIn'
  | 'CV & Profile'
  | 'Interview Prep'
  | 'Outreach'
  | 'Admin'
  | 'Parallel +1';

export interface RoadmapTask {
  id: string;
  phaseId: RoadmapPhaseId;
  group: string;
  title: string;
  tag: RoadmapTag;
  done: boolean;
  custom?: boolean;
  completedAt?: string | null;
}

export interface RoadmapWeeklyCounters {
  outreachSent: number;
  linkedinPosts: number;
  noAiCodingSessions: number;
  mockInterviews: number;
}

export interface RoadmapState {
  version: number;
  tasks: RoadmapTask[];
  weeklyCounters: RoadmapWeeklyCounters;
  updatedAt: string;
}

export interface RoadmapPhaseMeta {
  id: RoadmapPhaseId;
  label: string;
  shortLabel: string;
  period: string;
  objective: string;
}

export const ROADMAP_PHASES: readonly RoadmapPhaseMeta[] = [
  {
    id: 'phase-1',
    label: 'Phase 1 — Package, Publish & Build the Foundation',
    shortLabel: 'Phase 1 · Dec 2026',
    period: 'Dec 2 – Dec 31, 2026',
    objective:
      'Ship the 3 flagship showcase projects (Rodrigo Labs, Career Intelligence, and Personal Finance App) while capping the +1 parallel project at ≤25% of weekly time, and get your application foundation ready for January.',
  },
  {
    id: 'phase-2',
    label: 'Phase 2 — Traction Engine, Outreach & Interviews',
    shortLabel: 'Phase 2 · Jan 2027',
    period: 'January 2027',
    objective:
      'Generate a predictable interview pipeline (inbound + direct outreach at English-first companies in Berlin / Remote Germany) and rebuild fluency in no-AI live coding and System Design.',
  },
  {
    id: 'phase-3',
    label: 'Phase 3 — Conversion, Refinement & Scale',
    shortLabel: 'Phase 3 · Feb–Mar 2027',
    period: 'February – March 2027',
    objective:
      'Convert interviews into Mid-level/Senior offers or initial freelance clients by iterating based on real funnel metrics.',
  },
] as const;

export const WEEKLY_TARGETS = {
  applications: 6,
  outreachSent: 10,
  linkedinPosts: 2,
  noAiCodingSessions: 4,
  mockInterviews: 1,
} as const;

export function createDefaultRoadmapState(): RoadmapState {
  const now = new Date().toISOString();
  return {
    version: 1,
    updatedAt: now,
    weeklyCounters: {
      outreachSent: 0,
      linkedinPosts: 0,
      noAiCodingSessions: 0,
      mockInterviews: 0,
    },
    tasks: [
      // Phase 1 — Week 1 (Dec 2 – Dec 8)
      {
        id: 'f1-w1-profile-narrative',
        phaseId: 'phase-1',
        group: 'Week 1 (Dec 2 – Dec 8) · Showcase Infrastructure',
        title: 'Align Career Intelligence profile to Product Engineer (Frontend & AI-Native)',
        tag: 'CV & Profile',
        done: true,
        completedAt: now,
      },
      {
        id: 'f1-w1-portfolio-projects',
        phaseId: 'phase-1',
        group: 'Week 1 (Dec 2 – Dec 8) · Showcase Infrastructure',
        title: 'Finish the Projects section/page on your personal portfolio',
        tag: 'Portfolio',
        done: false,
      },
      {
        id: 'f1-w1-portfolio-cta',
        phaseId: 'phase-1',
        group: 'Week 1 (Dec 2 – Dec 8) · Showcase Infrastructure',
        title: 'Add portfolio CTA: Open to Product Engineer roles (Berlin / Remote Germany) & AI Prototyping Freelance',
        tag: 'Portfolio',
        done: false,
      },
      {
        id: 'f1-w1-rodrigo-labs-gh',
        phaseId: 'phase-1',
        group: 'Week 1 (Dec 2 – Dec 8) · Showcase Infrastructure',
        title: 'Publish Rodrigo Labs on GitHub (strip personal data, add .env.example, English README + short demo)',
        tag: 'GitHub',
        done: false,
      },
      {
        id: 'f1-w1-rodrigo-labs-lp',
        phaseId: 'phase-1',
        group: 'Week 1 (Dec 2 – Dec 8) · Showcase Infrastructure',
        title: 'Create the Rodrigo Labs landing page on your portfolio (problem, agent architecture, key trade-offs)',
        tag: 'Portfolio',
        done: false,
      },

      // Phase 1 — Week 2 (Dec 9 – Dec 15)
      {
        id: 'f1-w2-ci-gh',
        phaseId: 'phase-1',
        group: 'Week 2 (Dec 9 – Dec 15) · Ship All 3 Public Projects',
        title: 'Publish Career Intelligence on GitHub with an English README and setup guide',
        tag: 'GitHub',
        done: false,
      },
      {
        id: 'f1-w2-finance-gh',
        phaseId: 'phase-1',
        group: 'Week 2 (Dec 9 – Dec 15) · Ship All 3 Public Projects',
        title: 'Publish the Personal Finance App on GitHub (sanitized data + English README)',
        tag: 'GitHub',
        done: false,
      },
      {
        id: 'f1-w2-lps',
        phaseId: 'phase-1',
        group: 'Week 2 (Dec 9 – Dec 15) · Ship All 3 Public Projects',
        title: 'Create landing pages for both apps on your portfolio with a 45–60s GIF or walkthrough video',
        tag: 'Portfolio',
        done: false,
      },
      {
        id: 'f1-w2-post-rodrigo-labs',
        phaseId: 'phase-1',
        group: 'Week 2 (Dec 9 – Dec 15) · Ship All 3 Public Projects',
        title: 'Publish an English LinkedIn post presenting Rodrigo Labs as a real-world engineering case study',
        tag: 'LinkedIn',
        done: false,
      },
      {
        id: 'f1-w2-parallel-cap',
        phaseId: 'phase-1',
        group: 'Week 2 (Dec 9 – Dec 15) · Ship All 3 Public Projects',
        title: 'Advance the +1 parallel project while keeping it capped at ≤25% of weekly time',
        tag: 'Parallel +1',
        done: false,
      },

      // Phase 1 — Week 3 (Dec 16 – Dec 22)
      {
        id: 'f1-w3-linkedin-profile',
        phaseId: 'phase-1',
        group: 'Week 3 (Dec 16 – Dec 22) · Positioning, CV & Story Bank',
        title: 'Update LinkedIn in English: AI-Native Software Engineer + Featured projects, Projects & Skills cleanup',
        tag: 'LinkedIn',
        done: true,
        completedAt: now,
      },
      {
        id: 'f1-w3-cv-ats',
        phaseId: 'phase-1',
        group: 'Week 3 (Dec 16 – Dec 22) · Positioning, CV & Story Bank',
        title: 'Run the "So What? Why Should I Care?" audit on every bullet of your base CV and benchmark against 5 Berlin/Remote listings',
        tag: 'CV & Profile',
        done: true,
        completedAt: now,
      },
      {
        id: 'f1-w3-arch-pitch',
        phaseId: 'phase-1',
        group: 'Week 3 (Dec 16 – Dec 22) · Positioning, CV & Story Bank',
        title: 'Write and rehearse your 90-second ARCH "Tell me about yourself" pitch (handwritten bullets + recorded run)',
        tag: 'Interview Prep',
        done: false,
      },
      {
        id: 'f1-w3-salary-notice',
        phaseId: 'phase-1',
        group: 'Week 3 (Dec 16 – Dec 22) · Positioning, CV & Story Bank',
        title: 'Lock in your German salary range script (+10% buffer) and Jan 1, 2027 availability / Abschlusszeugnis talking points',
        tag: 'Interview Prep',
        done: false,
      },
      {
        id: 'f1-w3-closing-questions',
        phaseId: 'phase-1',
        group: 'Week 3 (Dec 16 – Dec 22) · Positioning, CV & Story Bank',
        title: 'Prepare role-specific Recruiter vs. Hiring Manager closing questions (zero generic templates)',
        tag: 'Interview Prep',
        done: false,
      },
      {
        id: 'f1-w3-star-inventory',
        phaseId: 'phase-1',
        group: 'Week 3 (Dec 16 – Dec 22) · Positioning, CV & Story Bank',
        title: 'Write your STAR Story Bank & Brag Log: 8–10 real career stories in English (AI, Module Federation, BFF, Figma collaboration)',
        tag: 'Interview Prep',
        done: true,
        completedAt: now,
      },
      {
        id: 'f1-w3-post-ci',
        phaseId: 'phase-1',
        group: 'Week 3 (Dec 16 – Dec 22) · Positioning, CV & Story Bank',
        title: 'Publish an English LinkedIn post about Career Intelligence (build-in-public storytelling)',
        tag: 'LinkedIn',
        done: false,
      },

      // Phase 1 — Week 4 (Dec 23 – Dec 31)
      {
        id: 'f1-w4-target-list',
        phaseId: 'phase-1',
        group: 'Week 4 (Dec 23 – Dec 31) · January Warm-Up',
        title: 'Map 25–30 English-first target companies (Berlin / Remote Germany) + recruiters and Engineering Managers',
        tag: 'Outreach',
        done: false,
      },
      {
        id: 'f1-w4-outreach-templates',
        phaseId: 'phase-1',
        group: 'Week 4 (Dec 23 – Dec 31) · January Warm-Up',
        title: 'Draft 2 short English direct-outreach templates linking to a relevant public project',
        tag: 'Outreach',
        done: false,
      },
      {
        id: 'f1-w4-coding-warmup',
        phaseId: 'phase-1',
        group: 'Week 4 (Dec 23 – Dec 31) · January Warm-Up',
        title: 'Run 2 light no-AI coding warm-up sessions (JS/TS/React fundamentals)',
        tag: 'Interview Prep',
        done: false,
      },
      {
        id: 'f1-w4-alg1',
        phaseId: 'phase-1',
        group: 'Week 4 (Dec 23 – Dec 31) · January Warm-Up',
        title: 'Confirm all ALG I (Agentur für Arbeit) registration and paperwork is finalized',
        tag: 'Admin',
        done: false,
      },

      // Phase 2 — January 2027
      {
        id: 'f2-cadence-content',
        phaseId: 'phase-2',
        group: 'Weekly Cadence · Traction & Interviews',
        title: 'Keep a 2x/week LinkedIn cadence (1 from your 65 articles + 1 project build-in-public case study)',
        tag: 'LinkedIn',
        done: false,
      },
      {
        id: 'f2-direct-outreach',
        phaseId: 'phase-2',
        group: 'Weekly Cadence · Traction & Interviews',
        title: 'Layer A: Send 8–12 direct messages/week to recruiters & Engineering Managers with a tailored project link',
        tag: 'Outreach',
        done: false,
      },
      {
        id: 'f2-three-star-triage',
        phaseId: 'phase-2',
        group: 'Weekly Cadence · Traction & Interviews',
        title: 'Rate all Para avaliar roles with the 3-Star Excitement System and focus 80% of energy on 3-Star applications',
        tag: 'Outreach',
        done: false,
      },
      {
        id: 'f2-surgical-apply',
        phaseId: 'phase-2',
        group: 'Weekly Cadence · Traction & Interviews',
        title: 'Layer B: Submit 5–8 high-conviction 3-Star applications/week (Mid-level & Senior, English-first) + 3–5 day LinkedIn follow-up',
        tag: 'Outreach',
        done: false,
      },
      {
        id: 'f2-coding-no-ai',
        phaseId: 'phase-2',
        group: 'Technical Prep · 60–90 min/weekday',
        title: 'Practice JS/TS/React coding without AI 3x/week (async flows, state, autocomplete, debounce, a11y)',
        tag: 'Interview Prep',
        done: false,
      },
      {
        id: 'f2-system-design',
        phaseId: 'phase-2',
        group: 'Technical Prep · 60–90 min/weekday',
        title: 'Study System Design 1x/week (Frontend SSR/CSR/Design Systems + AI Apps: RAG, tool calling, streaming, evals)',
        tag: 'Interview Prep',
        done: false,
      },
      {
        id: 'f2-mock-interviews',
        phaseId: 'phase-2',
        group: 'Technical Prep · 60–90 min/weekday',
        title: 'Run 1x/week English technical or behavioral mock interview using your STAR Story Bank',
        tag: 'Interview Prep',
        done: false,
      },

      // Phase 3 — February–March 2027
      {
        id: 'f3-funnel-audit',
        phaseId: 'phase-3',
        group: 'Conversion & Scale',
        title: 'Audit weekly funnel metrics (target ≥15–20% reply rate, ≥40% technical pass rate) and fix bottlenecks',
        tag: 'Outreach',
        done: false,
      },
      {
        id: 'f3-freelance-offer',
        phaseId: 'phase-3',
        group: 'Conversion & Scale',
        title: 'Package a crisp Freelance/Consulting offer (e.g. 2-week AI MVP or agent prototype for startups)',
        tag: 'Portfolio',
        done: false,
      },
      {
        id: 'f3-next-project-gate',
        phaseId: 'phase-3',
        group: 'Conversion & Scale',
        title: 'Start a new project only if it fills a recurring technical gap surfaced in real interviews',
        tag: 'GitHub',
        done: false,
      },
    ],
  };
}

export interface RoadmapAppendResult {
  state: RoadmapState;
  addedCount: number;
}

export function missingAiTransitionMilestones(tasks: readonly RoadmapTask[]) {
  const ids = new Set(tasks.map((task) => task.id));
  return AI_TRANSITION_MILESTONES.filter((milestone) => !ids.has(milestone.id));
}

export function nextRoadmapTimestamp(previous: string): string {
  return new Date(Math.max(Date.now(), (Date.parse(previous) || 0) + 1)).toISOString();
}

export function appendAiTransitionMilestones(state: RoadmapState): RoadmapAppendResult {
  const missing = missingAiTransitionMilestones(state.tasks);
  if (!missing.length) return { state, addedCount: 0 };
  return {
    state: {
      ...state,
      tasks: [...state.tasks, ...missing.map((milestone) => ({ ...milestone, done: false, custom: true }))],
      updatedAt: nextRoadmapTimestamp(state.updatedAt),
    },
    addedCount: missing.length,
  };
}

export interface RoadmapRepository {
  read(): Promise<RoadmapState>;
  save(state: RoadmapState, expectedUpdatedAt: string): Promise<RoadmapState>;
  appendAiTransitionMilestones(): Promise<RoadmapAppendResult>;
}
