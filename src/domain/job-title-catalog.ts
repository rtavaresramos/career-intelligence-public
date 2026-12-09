type Role = readonly [title: string, aliases?: string];
type RoleGroup = { label: string; roles: readonly Role[] };

const GROUPS: readonly RoleGroup[] = [
  {
    label: 'AI and data',
    roles: [
      ['AI Engineer', 'Engenheiro de IA | Engenharia de IA | KI-Ingenieur | Applied AI Engineer | GenAI Engineer'],
      ['AI Product Engineer', 'Engenheiro de produto de IA | AI Full Stack Engineer'],
      ['Machine Learning Engineer', 'Engenheiro de Machine Learning | ML Engineer'],
      ['MLOps Engineer', 'Engenheiro de MLOps | ML Platform Engineer'],
      ['Applied Scientist', 'Cientista aplicado | AI Research Scientist'],
      ['Data Analyst', 'Análise de Dados | Analista de dados | Datenanalyst'],
      ['Data Engineer', 'Engenheiro de dados | Dateningenieur'],
      ['Data Platform Engineer', 'Engenheiro de plataforma de dados | Datenplattform'],
      ['Analytics Engineer', 'Engenheiro de Analytics | Engenharia analítica'],
      ['Data Scientist', 'Cientista de dados | Datenwissenschaftler'],
      ['BI Analyst', 'Analista de Business Intelligence | Analista de BI | BI-Analyst'],
    ],
  },
  {
    label: 'Software engineering',
    roles: [
      ['Software Engineer', 'Engenheiro de software | Desenvolvedor de software | Softwareentwickler'],
      ['Frontend Engineer', 'Engenharia de Frontend | Desenvolvedor Front-end | Frontend-Entwickler'],
      ['Backend Engineer', 'Engenharia de Backend | Desenvolvedor Back-end | Backend-Entwickler'],
      ['Full Stack Engineer', 'Engenharia Full Stack | Desenvolvedor Full-stack | Fullstack-Entwickler'],
      ['Mobile Engineer', 'Desenvolvedor mobile | App-Entwickler'],
      ['iOS Engineer', 'iOS Developer | Desenvolvedor iOS'],
      ['Android Engineer', 'Android Developer | Desenvolvedor Android'],
      ['Engineering Manager', 'Gerente de Engenharia | Teamleitung Softwareentwicklung'],
      ['Tech Lead', 'Líder técnico | Lead Software Engineer'],
      ['Software Architect', 'Arquiteto de software | Softwarearchitekt'],
      ['Solutions Architect', 'Arquiteto de soluções | Lösungsarchitekt'],
    ],
  },
  {
    label: 'Platform, security, and quality',
    roles: [
      ['Platform Engineer', 'Engenheiro de plataforma | Plattformingenieur'],
      ['DevOps Engineer', 'Engenheiro DevOps | DevOps-Ingenieur'],
      ['Site Reliability Engineer', 'SRE | Engenheiro de confiabilidade'],
      ['Cloud Engineer', 'Engenheiro de nuvem | Cloud-Ingenieur'],
      ['Security Engineer', 'Engenheiro de segurança | IT-Sicherheitsingenieur'],
      ['Application Security Engineer', 'AppSec | Segurança de aplicações'],
      ['Cybersecurity Analyst', 'Analista de cibersegurança | IT-Sicherheitsanalyst'],
      ['QA Engineer', 'Analista de QA | Engenheiro de qualidade | QA-Ingenieur | Softwaretester'],
      ['Test Automation Engineer', 'Engenheiro de automação de testes | Testautomatisierung'],
    ],
  },
  {
    label: 'Product and design',
    roles: [
      ['Product Manager', 'Gestão de Produto | Gerente de produto | Produktmanager'],
      ['Product Owner', 'PO | Dono do produto'],
      ['Technical Product Owner', 'Product Owner técnico | Technischer Product Owner'],
      ['AI Product Manager', 'Gerente de produto de IA | KI-Produktmanager'],
      ['Technical Product Manager', 'Gerente técnico de produto | Technischer Produktmanager'],
      ['Growth Product Manager', 'Gerente de produto de crescimento'],
      ['Head of Product', 'Diretor de produto | Leitung Produktmanagement'],
      ['Product Operations Manager', 'Product Ops | Operações de produto'],
      ['Product Analyst', 'Analista de produto | Produktanalyst'],
      ['Product Designer', 'Design de Produto | Designer de produto digital | Produktdesigner'],
      ['Product Design Manager', 'Gerente de design de produto | Leitung Produktdesign'],
      ['UI Designer', 'Designer de interface | User Interface Designer | UI-Designer'],
      ['UX Designer', 'Designer de experiência | UX-Designer'],
      ['UX Researcher', 'Pesquisador UX | User Researcher | UX-Forscher | Nutzerforschung'],
      ['Service Designer', 'Designer de serviços | Service-Designer'],
      ['Design Systems Designer', 'Designer de design system | Designsysteme'],
      ['Content Designer', 'UX Writer | Redator UX | UX-Texter'],
    ],
  },
  {
    label: 'Marketing and growth',
    roles: [
      ['Marketing Manager', 'Marketing | Gerente de marketing | Marketingmanager'],
      ['Marketing Analyst', 'Analista de marketing | Marketing Analyst'],
      ['Digital Marketing Manager', 'Gerente de marketing digital | Online Marketing Manager | Onlinemarketing'],
      ['Head of Marketing', 'Diretor de marketing | Marketingleitung'],
      ['Growth Marketing Manager', 'Gerente de growth | Marketing de crescimento | Growth Manager'],
      ['Performance Marketing Manager', 'Marketing de performance | Paid Media Manager | Performance-Marketing'],
      ['Paid Media Specialist', 'Mídia paga | Gestor de tráfego | Paid Social | Media Buyer | PPC'],
      ['SEM Specialist', 'Paid Search | Mídia de busca | SEA'],
      ['User Acquisition Manager', 'Aquisição de usuários | UA Manager'],
      ['SEO Specialist', 'Especialista em SEO | SEO-Spezialist | Suchmaschinenoptimierung'],
      ['CRM Specialist', 'Analista de CRM | Especialista de CRM | CRM-Spezialist'],
      ['CRM Manager', 'Gerente de CRM | CRM-Manager'],
      ['Lifecycle Marketing Manager', 'Marketing de ciclo de vida | Retention Marketing Manager'],
      ['Marketing Automation Specialist', 'Especialista em automação de marketing | Marketing Automation'],
      ['Marketing Operations Manager', 'Operações de marketing | Marketing Ops | MarTech'],
      ['Marketing Analytics Manager', 'Gerente de analytics de marketing | Marketing Analytics'],
      ['Copywriter', 'Redator publicitário | Werbetexter'],
      ['Creative Strategist', 'Estrategista criativo | Kreativstrategie'],
      ['Communications Manager', 'Gerente de comunicação | PR Manager | Relações Públicas | Öffentlichkeitsarbeit'],
      ['Community Manager', 'Gestão de comunidade | Community-Management'],
      ['Influencer Marketing Manager', 'Marketing de influência | Influencer-Marketing'],
      ['Affiliate Marketing Manager', 'Marketing de afiliados | Affiliate-Marketing'],
      ['Account-Based Marketing Manager', 'ABM | Marketing baseado em contas'],
      ['Conversion Rate Optimization Specialist', 'CRO | Otimização de conversão'],
      ['Brand Manager', 'Gerente de marca | Markenmanager'],
      ['Content Marketing Manager', 'Gerente de marketing de conteúdo | Content-Marketing-Manager'],
      ['Social Media Manager', 'Gerente de redes sociais | Social-Media-Manager'],
      ['Product Marketing Manager', 'Gerente de marketing de produto | Produktmarketingmanager | PMM'],
      ['Demand Generation Manager', 'Gerente de geração de demanda | Demand Gen'],
      ['Field Marketing Manager', 'Marketing regional | Marketing de campo'],
    ],
  },
];

function searchWords(value: string): string[] {
  return value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
    .replace(/\b(front|back|full)[ -]+(end|stack)\b/g, '$1$2')
    .match(/[\p{L}\p{N}]+/gu) ?? [];
}

export function findJobTitles(query: string) {
  const words = searchWords(query);
  return GROUPS.flatMap(({ label, roles }) => {
    const matches = (value: string) => {
      const keywords = searchWords(value);
      return words.every((word) => keywords.some((keyword) => keyword.startsWith(word)));
    };
    const titles = roles.filter(([title, aliases]) => matches(label) || matches(`${title} ${aliases ?? ''}`))
      .map(([title]) => title);
    return titles.length ? [{ label, titles }] : [];
  });
}

export function jobTitleForms(title: string): string[] {
  const key = searchWords(title).join(' ');
  if (!key) return [];
  for (const { roles } of GROUPS) {
    for (const [name, aliases] of roles) {
      const forms = [name, ...(aliases?.split('|').map((alias) => alias.trim()) ?? [])];
      if (forms.some((form) => searchWords(form).join(' ') === key)) return forms;
    }
  }
  return [title];
}
