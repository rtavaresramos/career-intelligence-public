import { extractJdKeywords } from './application-quality-checks.ts';
import type { JobApplication } from './types.ts';
import type { Profile } from './profile.ts';

export interface HiringContact {
  name?: string;
  role?: string;
  linkedinUrl?: string;
  email?: string;
  outreachDraft?: string;
  sentAt?: string | null;
}

export function extractHiringContactFromJd(jd: string): HiringContact | null {
  const text = String(jd ?? '');
  if (!text.trim()) return null;

  const linkedinMatch = text.match(/https?:\/\/(?:www\.)?linkedin\.com\/in\/[A-Za-z0-9\-_%]+/i);
  const emailMatch = text.match(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/);
  const nameMatch = text.match(
    /(?:[Cc]ontact(?:\s+[Pp]erson)?|[Yy]our\s+[Cc]ontact|[Hh]iring\s+[Mm]anager|[Rr]ecruiter|[Aa]nsprechpartner(?:in)?|[Rr]each\s+out\s+to)\s*[:\-–]?\s*([A-ZÀ-Ý][a-zà-ÿ'-]+(?:\s+[A-ZÀ-Ý][a-zà-ÿ'-]+){1,2})/,
  );

  const name = nameMatch?.[1]?.trim();
  const linkedinUrl = linkedinMatch?.[0]?.trim();
  const email = emailMatch?.[0]?.trim();

  if (!name && !linkedinUrl && !email) return null;
  return {
    ...(name ? { name } : {}),
    ...(linkedinUrl ? { linkedinUrl } : {}),
    ...(email ? { email } : {}),
  };
}

function cleanCompanyDisplay(company: string): string {
  return company
    .replace(/\b(?:gmbh|ug|ag|inc\.?|ltd\.?|llc|se|s\.?a\.?|b\.?v\.?|sas|sarl|co\.?\s*kg)\b/gi, '')
    .replace(/[.,]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim() || company.trim();
}

export function buildLinkedInRecruiterSearchUrl(company: string): string {
  const cleanCompany = cleanCompanyDisplay(company);
  const query = encodeURIComponent(
    `"${cleanCompany}" AND (recruiter OR talent OR "engineering manager" OR CTO OR founder)`,
  );
  return `https://www.linkedin.com/search/results/people/?keywords=${query}`;
}

export function buildOutreachDraft(
  job: Pick<JobApplication, 'company' | 'role' | 'appliedAt'> & { jobDescription?: string },
  contact?: HiringContact | null,
  _profile?: Pick<Profile, 'targetRole' | 'noticePeriod'> | null,
): string {
  const firstName = contact?.name?.trim().split(/\s+/)[0];
  const greeting = firstName ? `Hi ${firstName},` : 'Hi,';
  const cleanRole = job.role
    .replace(/[\u{1F1E6}-\u{1F1FF}\p{Extended_Pictographic}]/gu, '')
    .replace(/\s*\([^)]*\)/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  const cleanCompany = cleanCompanyDisplay(job.company);

  const jdKeywords = job.jobDescription ? extractJdKeywords(job.jobDescription, 6) : [];
  // Prefer concrete tech/AI keywords that match Rodrigo's real stack
  const highlightPool = jdKeywords.filter((kw) => !/^(?:Python|Java|Go|Rust|C\+\+|Ruby|PHP|Kubernetes|K8s)$/i.test(kw));
  const topTwo = highlightPool.slice(0, 2);
  const stackFocus = topTwo.length === 2
    ? `${topTwo[0]}/${topTwo[1]}`
    : topTwo.length === 1
      ? topTwo[0]
      : 'TypeScript/AI';

  const full = `${greeting} I just applied for the ${cleanRole} role at ${cleanCompany}. I'm a Berlin-based ${stackFocus} engineer (5+ yrs B2B) and would love to connect if you're hiring for this team!`;
  if (full.length <= 200) return full;

  const shorter = `${greeting} I just applied for the ${cleanRole} role at ${cleanCompany}. I'm a Berlin-based ${stackFocus} engineer (5+ yrs B2B) and would love to connect!`;
  if (shorter.length <= 200) return shorter;

  const compact = `${greeting} Just applied for ${cleanRole} at ${cleanCompany}. Berlin-based ${stackFocus} engineer (5+ yrs B2B), would love to connect!`;
  if (compact.length <= 200) return compact;

  return `${greeting} Just applied at ${cleanCompany}. Berlin-based ${stackFocus} engineer (5+ yrs B2B), would love to connect!`.slice(0, 200);
}
