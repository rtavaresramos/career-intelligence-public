import { Input, MultiStepOptionList, MultiStepSummary, Textarea, type MultiStepOption, type MultiStepSummaryItem } from '@personal-platform/ui';
import type { PdfExtractorPort } from '../domain/pdf/contract.ts';
import type { Profile } from '../domain/profile.ts';
import { DesiredPositionsFields } from './desired-positions-fields.tsx';
import { PdfField } from './pdf-field.tsx';
import { ProfilePreferenceFields } from './profile-preference-fields.tsx';
import { EVIDENCE_PASTE_HINT } from './profile-evidence-modal.tsx';

export type FlowMode = 'choose' | 'pdf' | 'paste' | 'guided';
export type StepId =
  | 'choose'
  | 'pdf'
  | 'paste'
  | 'targetRole'
  | 'experience'
  | 'skills'
  | 'education'
  | 'evidence'
  | 'preferences'
  | 'review';

export const GUIDED_STEPS: StepId[] = [
  'targetRole',
  'experience',
  'skills',
  'education',
  'evidence',
  'preferences',
  'review',
];

export const IMPORT_STEPS: Record<'pdf' | 'paste', StepId[]> = {
  pdf: ['pdf', ...GUIDED_STEPS],
  paste: ['paste', ...GUIDED_STEPS],
};

export const STEP_META: Record<StepId, { title: string; description?: string }> = {
  choose: {
    title: 'How would you like to build your profile?',
    description: 'Choose to upload your resume or answer one question at a time.',
  },
  pdf: {
    title: 'Upload resume as PDF',
    description: 'We extract the text locally to pre-fill your profile. The original PDF is not saved.',
  },
  paste: {
    title: 'Paste resume text',
    description: 'Paste your resume content to extract experience, education, and skills.',
  },
  targetRole: {
    title: 'Which positions are you looking for?',
    description: 'We use your desired positions to prioritize jobs and contextualize analyses.',
  },
  experience: {
    title: 'Tell us about your experience',
    description: 'Summarize previous roles, responsibilities, or areas you have worked in.',
  },
  skills: {
    title: 'What are your main skills?',
    description: 'Technologies, tools, methodologies, or specialties you master.',
  },
  education: {
    title: 'Education and languages',
    description: 'Review education, courses, and languages relevant to jobs.',
  },
  evidence: {
    title: 'Highlight your achievements and deliverables',
    description: EVIDENCE_PASTE_HINT,
  },
  preferences: {
    title: 'Job preferences',
    description: 'Share your salary expectation and preferred modality (remote, hybrid, or on-site).',
  },
  review: {
    title: 'Review profile',
    description: 'Review the summary before saving. Click any item to adjust.',
  },
};

export function ProfileEditorStepContent({
  currentStep,
  options,
  summaryItems,
  profile,
  setProfile,
  cv,
  setCv,
  evidence,
  setEvidence,
  setFromPdf,
  onPdfText,
  keepsOriginal,
  roleSuggestion,
  referenceCv,
  setPdfBusy,
  pdfExtractor,
}: {
  currentStep: StepId;
  options: MultiStepOption[];
  summaryItems: MultiStepSummaryItem[];
  profile: Profile;
  setProfile: (next: Profile | ((current: Profile) => Profile)) => void;
  cv: string;
  setCv: (value: string) => void;
  evidence: string;
  setEvidence: (value: string) => void;
  setFromPdf: (value: boolean) => void;
  onPdfText: (text: string, file?: File) => void;
  keepsOriginal?: boolean;
  roleSuggestion?: string;
  referenceCv: string;
  setPdfBusy: (value: boolean) => void;
  pdfExtractor?: PdfExtractorPort;
}) {

  return (
    <div className="grid gap-4 pb-2">
      {currentStep === 'choose' && <MultiStepOptionList options={options} />}

      {currentStep === 'pdf' && pdfExtractor && (
        <>
          <PdfField
            extractor={pdfExtractor}
            label="Import resume as PDF"
            scannedMessage="The PDF appears to be an image. Upload a PDF with selectable text or go back and paste the resume text."
            keepsOriginal={keepsOriginal}
            onBusyChange={setPdfBusy}
            onExtract={(result, file) => {
              if (result?.status === 'text') onPdfText(result.text, file);
            }}
          />
          {cv && (
            <p role="status" className="text-xs text-primary-ink">
              You can continue with the already analyzed PDF or upload another file.
            </p>
          )}
        </>
      )}

      {currentStep === 'paste' && (
        <label className="grid gap-1.5 text-sm font-medium text-foreground">
          Resume text
          <Textarea
            value={cv}
            onChange={(event) => { setFromPdf(false); setCv(event.target.value); }}
            maxLength={50_000}
            rows={5}
            placeholder="Paste your resume text here…"
            className="min-h-[120px]"
          />
        </label>
      )}

      {currentStep === 'targetRole' && (
        <DesiredPositionsFields profile={profile} setProfile={setProfile} suggestion={roleSuggestion} />
      )}

      {currentStep === 'experience' && (
        <label className="grid gap-1.5 text-sm font-medium text-foreground">
          Professional experience
          <Textarea
            rows={4}
            maxLength={6_000}
            value={profile.experience}
            placeholder="E.g.: 5 years building React/TypeScript applications…"
            onChange={(event) => setProfile({ ...profile, experience: event.target.value })}
          />
        </label>
      )}

      {currentStep === 'skills' && (
        <label className="grid gap-1.5 text-sm font-medium text-foreground">
          Skills and tools
          <Textarea
            rows={4}
            maxLength={6_000}
            value={profile.skills}
            placeholder="E.g.: TypeScript, React, Node.js, SQL, WCAG accessibility…"
            onChange={(event) => setProfile({ ...profile, skills: event.target.value })}
          />
        </label>
      )}

      {currentStep === 'education' && (
        <div className="grid gap-3">
          <label className="grid gap-1.5 text-sm font-medium text-foreground">
            Academic background
            <Textarea
              rows={2}
              maxLength={6_000}
              value={profile.education}
              placeholder="E.g.: Bachelor in Computer Science"
              onChange={(event) => setProfile({ ...profile, education: event.target.value })}
            />
          </label>
          <label className="grid gap-1.5 text-sm font-medium text-foreground">
            Courses and certifications
            <Textarea
              rows={2}
              maxLength={6_000}
              value={profile.courses}
              onChange={(event) => setProfile({ ...profile, courses: event.target.value })}
            />
          </label>
          <label className="grid gap-1.5 text-sm font-medium text-foreground">
            Languages
            <Input
              value={profile.languages}
              maxLength={300}
              placeholder="E.g.: Native Portuguese, Advanced English"
              onChange={(event) => setProfile({ ...profile, languages: event.target.value })}
            />
          </label>
        </div>
      )}

      {currentStep === 'evidence' && (
        <label className="grid gap-1.5 text-sm font-medium text-foreground">
          Projects or results you want to highlight
          <Textarea
            rows={4}
            maxLength={6_000}
            value={evidence}
            placeholder="E.g.: Reduced checkout load time by 35% by migrating the bundle…"
            onChange={(event) => setEvidence(event.target.value)}
          />
        </label>
      )}

      {currentStep === 'preferences' && (
        <ProfilePreferenceFields profile={profile} setProfile={setProfile} cv={referenceCv} />
      )}

      {currentStep === 'review' && <MultiStepSummary items={summaryItems} />}
    </div>
  );
}
