import { MultiStepModal, type MultiStepOption } from '@personal-platform/ui';
import { FileText, FileUp, ListChecks } from 'lucide-react';
import { useState } from 'react';
import type { PdfExtractorPort } from '../domain/pdf/contract.ts';
import { desiredPositions, prefillProfile, PROFILE_FIELDS, suggestTargetRoles, type Profile, type ProfileState } from '../domain/profile.ts';
import { formatProfilePreferences, profileSalaryError } from '../domain/profile-preferences.ts';
import {
  GUIDED_STEPS,
  IMPORT_STEPS,
  ProfileEditorStepContent,
  STEP_META,
  type FlowMode,
  type StepId,
} from './profile-editor-steps.tsx';

interface ProfileEditorModalProps {
  profile: Profile;
  setProfile: (next: Profile | ((current: Profile) => Profile)) => void;
  cv: string;
  setCv: (value: string) => void;
  evidence: string;
  setEvidence: (value: string) => void;
  fromPdf: boolean;
  setFromPdf: (value: boolean) => void;
  pdfBusy: boolean;
  setPdfBusy: (value: boolean) => void;
  savedProfile: ProfileState['profile'];
  savedCv?: string;
  busy: boolean;
  error: string;
  pdfExtractor?: PdfExtractorPort;
  keepsOriginal?: boolean;
  onProfilePdf?: (file?: File) => void;
  onClose: () => void;
  onCloseAutoFocus: (event: Event) => void;
  onSave: () => void;
}

export function ProfileEditorModal({
  profile,
  setProfile,
  cv,
  setCv,
  evidence,
  setEvidence,
  fromPdf,
  setFromPdf,
  pdfBusy,
  setPdfBusy,
  savedProfile,
  savedCv,
  busy,
  error,
  pdfExtractor,
  keepsOriginal,
  onProfilePdf,
  onClose,
  onCloseAutoFocus,
  onSave,
}: ProfileEditorModalProps) {
  const [flow, setFlow] = useState<FlowMode>('choose');
  const [currentStep, setCurrentStep] = useState<StepId>('choose');
  const [reviewSnapshot, setReviewSnapshot] = useState<{ profile: Profile; evidence: string }>();
  const [importedText, setImportedText] = useState('');
  const roleSuggestion = importedText ? suggestTargetRoles(profile, importedText)[0] : undefined;

  const sequence: StepId[] = flow === 'choose'
    ? ['choose']
    : flow === 'guided'
      ? GUIDED_STEPS
      : IMPORT_STEPS[flow];
  const stepIndex = Math.max(0, sequence.indexOf(currentStep));
  const totalSteps = flow === 'choose' || reviewSnapshot ? 1 : sequence.length;
  const meta = STEP_META[currentStep];

  function startFlow(nextFlow: Exclude<FlowMode, 'choose'>) {
    setFlow(nextFlow);
    setCurrentStep(nextFlow === 'guided' ? GUIDED_STEPS[0] : IMPORT_STEPS[nextFlow][0]);
  }

  function editFromReview(step: StepId) {
    setReviewSnapshot({ profile, evidence });
    setCurrentStep(step);
  }

  function returnToReview() {
    setReviewSnapshot(undefined);
    setCurrentStep('review');
  }

  function goBack() {
    if (reviewSnapshot) {
      setProfile(reviewSnapshot.profile);
      setEvidence(reviewSnapshot.evidence);
      returnToReview();
      return;
    }
    if (flow === 'choose') return;
    if (stepIndex === 0) {
      setFlow('choose');
      setCurrentStep('choose');
      return;
    }
    setCurrentStep(sequence[stepIndex - 1]);
  }

  function reviewImportedText(text: string) {
    if (importedText !== text) {
      setImportedText(text);
      setProfile((current) => {
        const previousImport = prefillProfile(importedText, savedProfile);
        const nextImport = prefillProfile(text, savedProfile);
        const draft = { ...current };
        for (const field of PROFILE_FIELDS) {
          if (current[field] === previousImport[field]) draft[field] = nextImport[field];
        }
        return draft;
      });
    }
    setCurrentStep('targetRole');
  }

  function advance() {
    if (currentStep === 'review' && profileSalaryError(profile)) {
      editFromReview('preferences');
      return;
    }
    if (reviewSnapshot) {
      returnToReview();
      return;
    }
    if ((currentStep === 'pdf' || currentStep === 'paste') && cv.trim()) {
      setFromPdf(currentStep === 'pdf');
      reviewImportedText(cv);
      return;
    }
    if (currentStep === 'review') {
      onSave();
      return;
    }
    const next = sequence[stepIndex + 1];
    if (next) setCurrentStep(next);
  }

  const options: MultiStepOption[] = [
    ...(pdfExtractor
      ? [{
          id: 'pdf',
          title: 'Upload a resume PDF',
          description: 'Import a PDF to prefill your profile.',
          icon: <FileUp className="size-4" aria-hidden="true" />,
          onSelect: () => startFlow('pdf'),
        }]
      : []),
    {
      id: 'paste',
      title: 'Paste resume text',
      description: 'Paste your resume text to extract key details.',
      icon: <FileText className="size-4" aria-hidden="true" />,
      onSelect: () => startFlow('paste'),
    },
    {
      id: 'guided',
      title: 'Responder passo a passo',
      description: 'Build your profile one question at a time.',
      icon: <ListChecks className="size-4" aria-hidden="true" />,
      onSelect: () => startFlow('guided'),
    },
  ];

  const primaryDisabled =
    pdfBusy ||
    (currentStep === 'pdf' && (!fromPdf || !cv.trim())) ||
    (currentStep === 'paste' && !cv.trim()) ||
    (currentStep === 'preferences' && Boolean(profileSalaryError(profile))) ||
    (currentStep === 'targetRole' && desiredPositions(profile).length === 0);

  const summaryItems = [
    {
      id: 'targetRole',
      label: 'Target roles',
      value: desiredPositions(profile).join(' · ') || 'Not provided',
      onEdit: () => editFromReview('targetRole'),
    },
    {
      id: 'experience',
      label: 'Experience',
      value: profile.experience ? `${profile.experience.slice(0, 48)}${profile.experience.length > 48 ? '…' : ''}` : 'Not provided',
      onEdit: () => editFromReview('experience'),
    },
    {
      id: 'skills',
      label: 'Skills',
      value: profile.skills ? `${profile.skills.slice(0, 48)}${profile.skills.length > 48 ? '…' : ''}` : 'Not provided',
      onEdit: () => editFromReview('skills'),
    },
    {
      id: 'education',
      label: 'Education and languages',
      value: [profile.education, profile.courses, profile.languages].filter(Boolean).join(' · ') || 'Not provided',
      onEdit: () => editFromReview('education'),
    },
    {
      id: 'evidence',
      label: 'Conquista ou entrega',
      value: evidence ? `${evidence.slice(0, 48)}${evidence.length > 48 ? '…' : ''}` : 'None added',
      onEdit: () => editFromReview('evidence'),
    },
    {
      id: 'preferences',
      label: 'Faixa e modalidade',
      value: formatProfilePreferences(profile) || 'Not provided',
      onEdit: () => editFromReview('preferences'),
    },
  ];

  return (
    <MultiStepModal
      open
      onCloseAutoFocus={onCloseAutoFocus}
      onOpenChange={(open) => { if (!open) onClose(); }}
      title={meta.title}
      description={currentStep === 'pdf' && keepsOriginal
        ? 'We extract the text locally to prefill your profile and save the original PDF with your resume.'
        : meta.description}
      step={stepIndex + 1}
      totalSteps={totalSteps}
      stepKey={`${flow}:${currentStep}`}
      onBack={flow !== 'choose' ? goBack : undefined}
      backLabel={reviewSnapshot ? 'Cancel editing' : undefined}
      primaryLabel={flow === 'choose' || (currentStep === 'pdf' && !fromPdf)
        ? undefined
        : currentStep === 'review' ? 'Save profile' : reviewSnapshot ? 'Back to review' : 'Continue'}
      onPrimary={flow === 'choose' ? undefined : advance}
      dirty={Boolean(cv || evidence || profile !== savedProfile)}
      primaryDisabled={primaryDisabled}
      busy={busy}
      error={error}
    >
      <ProfileEditorStepContent
        currentStep={currentStep}
        options={options}
        summaryItems={summaryItems}
        profile={profile}
        setProfile={setProfile}
        cv={currentStep === 'pdf' && !fromPdf ? '' : cv}
        setCv={setCv}
        evidence={evidence}
        setEvidence={setEvidence}
        setFromPdf={setFromPdf}
        keepsOriginal={keepsOriginal}
        onPdfText={(text, file) => {
          onProfilePdf?.(file);
          setFromPdf(true);
          setCv(text);
          reviewImportedText(text);
        }}
        roleSuggestion={roleSuggestion}
        referenceCv={cv || savedCv || ''}
        setPdfBusy={setPdfBusy}
        pdfExtractor={pdfExtractor}
      />
    </MultiStepModal>
  );
}
