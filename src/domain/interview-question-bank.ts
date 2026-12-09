import type { JobApplication } from './types.ts';

export type QuestionAudience = 'recruiter' | 'hiringManager';

export type QuestionSignal =
  | 'ai_agents'
  | 'voice_audio'
  | 'energy_climate'
  | 'fintech_compliance'
  | 'healthtech'
  | 'marketplace_ecommerce'
  | 'b2b_saas'
  | 'devtools_infra'
  | 'frontend_ux'
  | 'fullstack_product'
  | 'python_ml_data'
  | 'scale_distributed'
  | 'i18n_multimarket'
  | 'security_gdpr'
  | 'early_startup'
  | 'scaleup_growth'
  | 'enterprise_dach'
  | 'remote_distributed';

export interface QuestionContext {
  company: string;
  role: string;
  stackLabel: string;
  signals: Set<QuestionSignal>;
}

export interface BankQuestion {
  id: string;
  audience: QuestionAudience;
  angle: string;
  signals: readonly QuestionSignal[];
  weight?: number;
  render: (ctx: QuestionContext) => string;
}

export interface TailoredQuestionsResult {
  recruiter: string[];
  hiringManager: string[];
  detectedSignals: QuestionSignal[];
  signalLabels: string[];
}

export const SIGNAL_LABELS: Record<QuestionSignal, string> = {
  ai_agents: 'AI / LLM',
  voice_audio: 'Voice & Audio AI',
  energy_climate: 'Energy & Climate',
  fintech_compliance: 'FinTech & Regulated',
  healthtech: 'HealthTech',
  marketplace_ecommerce: 'Marketplace / Commerce',
  b2b_saas: 'B2B SaaS',
  devtools_infra: 'DevTools & Platform',
  frontend_ux: 'Frontend & UX',
  fullstack_product: 'Full-Stack Product',
  python_ml_data: 'Python / ML Data',
  scale_distributed: 'Scale & Systems',
  i18n_multimarket: 'Multi-Market / i18n',
  security_gdpr: 'Privacy & GDPR',
  early_startup: 'Early-Stage 0→1',
  scaleup_growth: 'Scale-Up Growth',
  enterprise_dach: 'Enterprise / DACH',
  remote_distributed: 'Remote / Distributed',
};

const SIGNAL_PATTERNS: readonly [QuestionSignal, RegExp][] = [
  ['ai_agents', /\b(ai|llm|genai|agent|agentic|openai|anthropic|claude|rag|mcp|prompt|copilot|embedding|langchain|evals?)\b/i],
  ['voice_audio', /\b(voice|speech|tts|stt|audio|telephony|call center|contact center|realtime|real-time)\b/i],
  ['energy_climate', /\b(energy|climate|solar|heat pump|metering|submetering|grid|renewable|carbon|esg|sustainability|iot|building|ista|reonic)\b/i],
  ['fintech_compliance', /\b(fintech|banking|payment|accounting|invoice|tax|insurance|insurtech|bafin|kyc|aml|ledger|billing|treasury|compliance)\b/i],
  ['healthtech', /\b(health|medtech|clinical|patient|hospital|biotech|pharma|diagnostic|ehr|medical)\b/i],
  ['marketplace_ecommerce', /\b(marketplace|e-?commerce|checkout|catalog|merchant|supplier|buyer|logistics|supply chain|fulfillment)\b/i],
  ['b2b_saas', /\b(b2b|saas|enterprise|workflow|crm|erp|procurement|platform|customers|tenants?)\b/i],
  ['devtools_infra', /\b(devtools|sdk|developer experience|dx|cli|infrastructure|observability|ci\/cd|api platform|compiler|runtime)\b/i],
  ['frontend_ux', /\b(react|vue|nuxt|next\.?js|astro|frontend|design system|figma|accessibility|wcag|tailwind|css|ui\/ux)\b/i],
  ['fullstack_product', /\b(full[- ]?stack|product engineer|end-to-end|node\.?js|typescript|bff|graphql|rest api)\b/i],
  ['python_ml_data', /\b(python|fastapi|pytorch|mlops|vector|pgvector|qdrant|data pipeline|inference|gpu|fine-?tun)\b/i],
  ['scale_distributed', /\b(microservices|kubernetes|k8s|kafka|distributed|high[- ]traffic|latency|throughput|sla|multi-?region)\b/i],
  ['i18n_multimarket', /\b(i18n|locali[sz]ation|multilingual|international|european markets|dach|expansion|languages?)\b/i],
  ['security_gdpr', /\b(gdpr|dsgvo|iso\s*27001|soc\s*2|privacy|data sovereignty|on-?prem|self-?host|security|encryption)\b/i],
  ['early_startup', /\b(seed|pre-?seed|founding|0[- ]to[- ]1|early[- ]stage|greenfield|small team|flat hierarchy|first engineer)\b/i],
  ['scaleup_growth', /\b(series\s*[a-d]|scale-?up|hypergrowth|rapidly growing|scaling the team|high-?growth)\b/i],
  ['enterprise_dach', /\b(gmbh|ag\b|konzern|enterprise|legacy|moderni[sz]ation|transformation|tariff|betriebsrat|established)\b/i],
  ['remote_distributed', /\b(remote|distributed|async|work from anywhere|home office|hybrid)\b/i],
];

const STACK_DETECTORS: readonly [string, RegExp][] = [
  ['TypeScript', /\btypescript\b/i],
  ['React', /\breact\b/i],
  ['Next.js', /\bnext\.?js\b/i],
  ['Vue/Nuxt', /\b(vue|nuxt)\b/i],
  ['Node.js', /\bnode\.?js\b/i],
  ['Python', /\bpython\b/i],
  ['RAG / LLMs', /\b(rag|llm|agentic|openai|langchain)\b/i],
  ['Kubernetes', /\b(kubernetes|k8s)\b/i],
  ['PostgreSQL', /\b(postgres|postgresql)\b/i],
  ['GraphQL', /\bgraphql\b/i],
];

export function cleanCompanyName(raw: string): string {
  return String(raw ?? '')
    .replace(/\s*[|—–-]\s*(?:linkedin|indeed|stepstone|glassdoor|berlin|germany|remote|hybrid).*$/i, '')
    .replace(/\s*\((?:m\/w\/d|m\/f\/d|f\/m\/d|d\/m\/w|all genders)\)/gi, '')
    .replace(/\s+/g, ' ')
    .trim() || 'the company';
}

export function cleanRoleTitle(raw: string): string {
  return String(raw ?? '')
    .replace(/\s*[|—–]\s*(?:berlin|munich|hamburg|germany|remote|hybrid|linkedin|jobs).*$/i, '')
    .replace(/\s*\((?:m\/w\/d|m\/f\/d|f\/m\/d|d\/m\/w|all genders)\)/gi, '')
    .replace(/\s+at\s+[^|—–]+$/i, '')
    .replace(/\s+/g, ' ')
    .trim() || 'this role';
}

export function detectQuestionContext(
  job: Pick<JobApplication, 'company' | 'role' | 'location' | 'jobDescription'>,
): QuestionContext {
  const company = cleanCompanyName(job.company);
  const role = cleanRoleTitle(job.role);
  const corpus = `${job.company} ${job.role} ${job.location ?? ''} ${job.jobDescription}`;

  const signals = new Set<QuestionSignal>();
  for (const [signal, pattern] of SIGNAL_PATTERNS) {
    if (pattern.test(corpus)) signals.add(signal);
  }

  const stackMatches: string[] = [];
  for (const [label, pattern] of STACK_DETECTORS) {
    if (pattern.test(corpus)) stackMatches.push(label);
    if (stackMatches.length >= 2) break;
  }
  const stackLabel = stackMatches.length > 0 ? stackMatches.join(' / ') : 'the core stack';

  return { company, role, stackLabel, signals };
}

export const INTERVIEW_QUESTION_BANK: readonly BankQuestion[] = [
  // ── RECRUITER: AI & Product Org ──────────────────────────────────────────
  {
    id: 'rec-ai-maturity',
    audience: 'recruiter',
    angle: 'AI Maturity',
    signals: ['ai_agents', 'python_ml_data'],
    weight: 3,
    render: (c) =>
      `Is this ${c.role} hire focused more on shipping customer-facing AI features quickly, or hardening existing AI prototypes into reliable production systems at ${c.company}?`,
  },
  {
    id: 'rec-ai-team-shape',
    audience: 'recruiter',
    angle: 'Team Topology',
    signals: ['ai_agents', 'voice_audio'],
    weight: 2,
    render: (c) =>
      `How are AI/ML engineers and product engineers organized at ${c.company} — embedded in the same squad, or split into a platform team and product teams?`,
  },
  {
    id: 'rec-energy-transformation',
    audience: 'recruiter',
    angle: 'Domain Edge',
    signals: ['energy_climate', 'enterprise_dach'],
    weight: 3,
    render: (c) =>
      `In energy/climate tech, digital teams sometimes run into friction with legacy hardware or operations — how much autonomy does this engineering unit have at ${c.company}?`,
  },
  {
    id: 'rec-fintech-pace',
    audience: 'recruiter',
    angle: 'Regulated Velocity',
    signals: ['fintech_compliance', 'security_gdpr'],
    weight: 3,
    render: (c) =>
      `In a regulated space, release cycles can vary a lot — how often does this team ship to production at ${c.company}, and how early is compliance brought into product discovery?`,
  },
  {
    id: 'rec-health-impact',
    audience: 'recruiter',
    angle: 'Clinical Context',
    signals: ['healthtech'],
    weight: 3,
    render: (c) =>
      `How closely do engineers at ${c.company} get to see real clinical or patient workflows, versus working mostly through product specs?`,
  },
  {
    id: 'rec-startup-runway',
    audience: 'recruiter',
    angle: 'Stage & Priorities',
    signals: ['early_startup'],
    weight: 3,
    render: (c) =>
      `What are the 1–2 company milestones ${c.company} is racing toward in the next 12 months that made opening this ${c.role} role a priority right now?`,
  },
  {
    id: 'rec-scaleup-hiring',
    audience: 'recruiter',
    angle: 'Growth Signal',
    signals: ['scaleup_growth', 'b2b_saas'],
    weight: 2,
    render: (c) =>
      `Is this ${c.role} opening driven by a brand-new product bet at ${c.company}, or scaling a core product that already has strong customer pull?`,
  },
  {
    id: 'rec-enterprise-modern',
    audience: 'recruiter',
    angle: 'Org Culture',
    signals: ['enterprise_dach'],
    weight: 2,
    render: (c) =>
      `When senior engineers join ${c.company} from faster-moving product teams, what surprises them positively — and what usually takes the most adjustment?`,
  },
  {
    id: 'rec-remote-rituals',
    audience: 'recruiter',
    angle: 'Remote Alignment',
    signals: ['remote_distributed'],
    weight: 2,
    render: (c) =>
      `How does ${c.company} keep decision-making crisp across a distributed setup without turning engineers' calendars into nonstop meetings?`,
  },
  {
    id: 'rec-i18n-language',
    audience: 'recruiter',
    angle: 'Working Language',
    signals: ['i18n_multimarket', 'enterprise_dach'],
    weight: 2,
    render: (c) =>
      `What is the day-to-day working language across engineering, product, and leadership at ${c.company} — especially in architecture reviews and stakeholder meetings?`,
  },
  {
    id: 'rec-product-ownership',
    audience: 'recruiter',
    angle: 'Product Ownership',
    signals: ['fullstack_product', 'frontend_ux', 'b2b_saas'],
    weight: 2,
    render: (c) =>
      `At ${c.company}, are engineers brought in during problem discovery with PMs and designers, or mostly once tickets are already scoped?`,
  },
  {
    id: 'rec-marketplace-sides',
    audience: 'recruiter',
    angle: 'Business Focus',
    signals: ['marketplace_ecommerce'],
    weight: 2,
    render: (c) =>
      `Which side of the marketplace is getting the biggest engineering investment at ${c.company} this year — acquisition/conversion, supplier tooling, or internal automation?`,
  },
  {
    id: 'rec-interview-signal',
    audience: 'recruiter',
    angle: 'Interview Edge',
    signals: [],
    weight: 1,
    render: (c) =>
      `Looking at the candidates who stood out most to the hiring manager for this ${c.role} role at ${c.company}, what separated a strong hire from a good generalist?`,
  },
  {
    id: 'rec-promotion-bar',
    audience: 'recruiter',
    angle: 'Growth Bar',
    signals: [],
    weight: 1,
    render: (c) =>
      `Think of an engineer who grew quickly at ${c.company} over the past year — what behaviors or impact made them stand out?`,
  },
  {
    id: 'rec-backfill-or-new',
    audience: 'recruiter',
    angle: 'Role Context',
    signals: [],
    weight: 1,
    render: (c) =>
      `What triggered opening this ${c.role} role now — is it a new initiative, team expansion, or replacing someone who moved internally?`,
  },
  {
    id: 'rec-onboarding-90d',
    audience: 'recruiter',
    angle: 'Onboarding',
    signals: [],
    weight: 1,
    render: (c) =>
      `What does the first 30 to 60 days look like for a senior engineer joining ${c.company} — do people ship to production in week one or ramp through a structured onboarding?`,
  },

  // ── HIRING MANAGER: AI, Stack, Architecture & Strategy ──────────────────
  {
    id: 'hm-ai-evals',
    audience: 'hiringManager',
    angle: 'AI Reliability',
    signals: ['ai_agents', 'python_ml_data'],
    weight: 4,
    render: (c) =>
      `How do you measure whether an AI feature at ${c.company} actually got better before shipping a prompt or model change — offline evals, shadow traffic, or human review?`,
  },
  {
    id: 'hm-ai-bottleneck',
    audience: 'hiringManager',
    angle: 'AI Bottleneck',
    signals: ['ai_agents'],
    weight: 3,
    render: (c) =>
      `Right now at ${c.company}, is the harder problem with AI features getting model accuracy high enough, designing UX that handles uncertainty gracefully, or keeping latency and cost predictable?`,
  },
  {
    id: 'hm-ai-guardrails',
    audience: 'hiringManager',
    angle: 'Agent Guardrails',
    signals: ['ai_agents', 'security_gdpr'],
    weight: 3,
    render: (c) =>
      `When AI workflows touch real customer data or trigger actions at ${c.company}, where do you draw the line between full automation and human-in-the-loop approval?`,
  },
  {
    id: 'hm-voice-latency',
    audience: 'hiringManager',
    angle: 'Real-Time UX',
    signals: ['voice_audio'],
    weight: 4,
    render: (c) =>
      `With real-time voice or audio interactions at ${c.company}, where is most of your latency budget going today — turn detection, inference, or downstream tool calls?`,
  },
  {
    id: 'hm-energy-data',
    audience: 'hiringManager',
    angle: 'Domain Architecture',
    signals: ['energy_climate'],
    weight: 4,
    render: (c) =>
      `In energy and building/installer workflows, real-world data is notoriously messy — what is the trickiest data quality or integration challenge your team at ${c.company} is dealing with right now?`,
  },
  {
    id: 'hm-fintech-correctness',
    audience: 'hiringManager',
    angle: 'Correctness vs Speed',
    signals: ['fintech_compliance'],
    weight: 4,
    render: (c) =>
      `How does the team at ${c.company} balance moving fast on customer-facing product features with strict auditability and zero-error tolerance on financial flows?`,
  },
  {
    id: 'hm-gdpr-advantage',
    audience: 'hiringManager',
    angle: 'Privacy Engineering',
    signals: ['security_gdpr', 'enterprise_dach'],
    weight: 3,
    render: (c) =>
      `With European enterprise customers caring deeply about GDPR and data sovereignty, how does that shape your architecture choices at ${c.company} (e.g., EU hosting, self-hosted models, or tenant isolation)?`,
  },
  {
    id: 'hm-frontend-architecture',
    audience: 'hiringManager',
    angle: 'Frontend Scale',
    signals: ['frontend_ux'],
    weight: 3,
    render: (c) =>
      `Looking at your ${c.stackLabel} codebase today, what's the biggest source of friction for engineers — state/data-fetching complexity, design system consistency, or build/test speed?`,
  },
  {
    id: 'hm-fullstack-boundaries',
    audience: 'hiringManager',
    angle: 'Full-Stack Ownership',
    signals: ['fullstack_product'],
    weight: 3,
    render: (c) =>
      `In this ${c.role} role at ${c.company}, how is work typically split across ${c.stackLabel} — do engineers own a vertical slice from UI to database/API, or specialize by layer?`,
  },
  {
    id: 'hm-devtools-dogfood',
    audience: 'hiringManager',
    angle: 'Developer UX',
    signals: ['devtools_infra'],
    weight: 3,
    render: (c) =>
      `What's the hardest API or DX abstraction decision the team at ${c.company} had to make recently — where power users wanted flexibility but new users needed simplicity?`,
  },
  {
    id: 'hm-marketplace-conversion',
    audience: 'hiringManager',
    angle: 'Product Metrics',
    signals: ['marketplace_ecommerce', 'b2b_saas'],
    weight: 3,
    render: (c) =>
      `Which single product metric is this team directly trying to move over the next two quarters at ${c.company}, and what's the current hypothesis for moving it?`,
  },
  {
    id: 'hm-scale-incidents',
    audience: 'hiringManager',
    angle: 'Reliability',
    signals: ['scale_distributed'],
    weight: 3,
    render: (c) =>
      `What was the most interesting production bottleneck or scaling surprise the team hit at ${c.company} in the last 6 months, and how did it change your architecture?`,
  },
  {
    id: 'hm-startup-shortcut',
    audience: 'hiringManager',
    angle: '0→1 Tech Debt',
    signals: ['early_startup'],
    weight: 3,
    render: (c) =>
      `At ${c.company}'s current stage, what's one deliberate technical shortcut you took to ship fast that you're most eager for a senior engineer to rethink?`,
  },
  {
    id: 'hm-enterprise-legacy',
    audience: 'hiringManager',
    angle: 'Modernization',
    signals: ['enterprise_dach'],
    weight: 3,
    render: (c) =>
      `How is ${c.company} sequencing the transition between existing systems and new ${c.stackLabel} / modern services — strangler-fig migrations, or greenfield product lines?`,
  },
  {
    id: 'hm-i18n-scale',
    audience: 'hiringManager',
    angle: 'Multi-Market',
    signals: ['i18n_multimarket'],
    weight: 2,
    render: (c) =>
      `Supporting multiple markets/languages often creates hidden edge cases in UX and data models — how is ${c.company} handling localization and country-specific rules today?`,
  },
  {
    id: 'hm-ai-coding-culture',
    audience: 'hiringManager',
    angle: 'Engineering Workflow',
    signals: ['fullstack_product', 'ai_agents', 'scaleup_growth'],
    weight: 2,
    render: (c) =>
      `How is the engineering team at ${c.company} adopting AI coding tools and automated review in day-to-day development — any guardrails you've found essential?`,
  },
  {
    id: 'hm-6month-win',
    audience: 'hiringManager',
    angle: '6-Month Bar',
    signals: [],
    weight: 1,
    render: (c) =>
      `Six months from now, what concrete outcome would make you look back and say hiring me as ${c.role} at ${c.company} was a home run?`,
  },
  {
    id: 'hm-tradeoffs',
    audience: 'hiringManager',
    angle: 'Trade-offs',
    signals: [],
    weight: 1,
    render: (c) =>
      `Think of a recent moment at ${c.company} where a deadline and engineering quality collided — how did the team actually resolve it?`,
  },
  {
    id: 'hm-unpopular-problem',
    audience: 'hiringManager',
    angle: 'Real Friction',
    signals: [],
    weight: 1,
    render: (c) =>
      `If you could wave a magic wand and eliminate one recurring engineering bottleneck on this team at ${c.company} tomorrow, what would it be?`,
  },
  {
    id: 'hm-decision-rfc',
    audience: 'hiringManager',
    angle: 'Tech Decisions',
    signals: [],
    weight: 1,
    render: (c) =>
      `When an engineer at ${c.company} proposes a meaningful architecture or product change, what does the path from idea to shipped code actually look like?`,
  },
];

function hashSeed(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function selectAudienceQuestions(
  audience: QuestionAudience,
  ctx: QuestionContext,
  count: number,
  seedOffset: number,
): string[] {
  const baseSeed = hashSeed(`${ctx.company}|${ctx.role}|${audience}`);
  const pool = INTERVIEW_QUESTION_BANK.filter((q) => q.audience === audience);

  const scored = pool.map((q) => {
    let matchedCount = 0;
    for (const sig of q.signals) {
      if (ctx.signals.has(sig)) matchedCount += 1;
    }
    const isGeneric = q.signals.length === 0;
    const relevance = isGeneric ? 1 : matchedCount * (q.weight ?? 2);
    const tieBreaker = hashSeed(`${q.id}|${baseSeed}`) % 1000;
    return { q, matchedCount, relevance, isGeneric, tieBreaker };
  });

  // Prioritize domain/stack-matched questions first, then generic fallback questions
  const matched = scored
    .filter((item) => item.matchedCount > 0)
    .sort((a, b) => b.relevance - a.relevance || a.tieBreaker - b.tieBreaker);
  const generic = scored
    .filter((item) => item.isGeneric)
    .sort((a, b) => a.tieBreaker - b.tieBreaker);

  const ordered = [...matched, ...generic];
  if (ordered.length === 0) return [];

  // Rotate through top relevant candidates when seedOffset > 0 (e.g. "Shuffle questions")
  const windowSize = Math.min(ordered.length, Math.max(count * 3, matched.length));
  const topWindow = ordered.slice(0, windowSize);
  const start = seedOffset > 0 ? (seedOffset * count) % topWindow.length : 0;

  const picked: BankQuestion[] = [];
  const usedAngles = new Set<string>();

  for (let i = 0; i < topWindow.length && picked.length < count; i += 1) {
    const candidate = topWindow[(start + i) % topWindow.length].q;
    if (usedAngles.has(candidate.angle) && topWindow.length > count) continue;
    usedAngles.add(candidate.angle);
    picked.push(candidate);
  }

  for (let i = 0; i < ordered.length && picked.length < count; i += 1) {
    const candidate = ordered[i].q;
    if (!picked.includes(candidate)) picked.push(candidate);
  }

  return picked.map((q) => q.render(ctx));
}

export function selectTailoredClosingQuestions(
  job: Pick<JobApplication, 'company' | 'role' | 'location' | 'jobDescription'>,
  options: { count?: number; variantOffset?: number } = {},
): TailoredQuestionsResult {
  const count = options.count ?? 3;
  const variantOffset = Math.max(0, Math.floor(options.variantOffset ?? 0));
  const ctx = detectQuestionContext(job);
  const detectedSignals = Array.from(ctx.signals);

  return {
    recruiter: selectAudienceQuestions('recruiter', ctx, count, variantOffset),
    hiringManager: selectAudienceQuestions('hiringManager', ctx, count, variantOffset),
    detectedSignals,
    signalLabels: detectedSignals.slice(0, 5).map((s) => SIGNAL_LABELS[s]),
  };
}
