import { Button, Card, CardContent } from '@personal-platform/ui';
import { CheckCircle2, Circle, Lock } from 'lucide-react';
import type { OnboardingJourney } from '../domain/onboarding-journey.ts';
import type { ProfileImageKind, ProfileState } from '../domain/profile.ts';
import { ProfileAvatarRing } from './profile-avatar-ring.tsx';

interface ProfileCompletionCardProps {
  journey: OnboardingJourney;
  profileState: ProfileState;
  hasData: boolean;
  cleanupPending: boolean;
  onChangeImage(kind: ProfileImageKind, dataUrl: string | null): Promise<void>;
  savingProfile?: boolean;
  onCreateProfile: () => void;
  onViewEvidence: () => void;
  onNavigate: (href: string) => void;
}

function resolveNextCta(
  journey: OnboardingJourney,
  hasData: boolean,
  actions: Pick<ProfileCompletionCardProps, 'onCreateProfile' | 'onViewEvidence' | 'onNavigate'>,
): { label: string; onClick: () => void } {
  const profileStep = journey.steps.find((step) => step.id === 'profile');
  const documentsStep = journey.steps.find((step) => step.id === 'documents');
  const missingEvidence = journey.missingItems.some((item) => item.id === 'evidence');

  if (profileStep?.status !== 'completed') {
    return { label: hasData ? 'Complete profile' : 'Create profile', onClick: actions.onCreateProfile };
  }
  if (documentsStep?.status !== 'completed') {
    return { label: 'Save a resume', onClick: () => actions.onNavigate('#/perfil?secao=documentos') };
  }
  if (missingEvidence) {
    return { label: 'View achievements', onClick: actions.onViewEvidence };
  }
  if (journey.missingItems.length > 0) {
    return { label: 'Complete profile', onClick: actions.onCreateProfile };
  }
  return { label: 'Open applications', onClick: () => actions.onNavigate('#/') };
}

export function ProfileCompletionCard({
  journey,
  profileState,
  hasData,
  cleanupPending,
  onChangeImage,
  savingProfile,
  onCreateProfile,
  onViewEvidence,
  onNavigate,
}: ProfileCompletionCardProps) {
  const nextCta = resolveNextCta(journey, hasData, { onCreateProfile, onViewEvidence, onNavigate });
  const activeStepId = journey.steps.find((step) => step.status === 'available')?.id;
  const headingTitle = profileState.profile.targetRole.trim() || 'Build your profile';
  const subtitle = journey.percent === 100
    ? 'Your profile is ready for application preparation.'
    : journey.percent === 0
      ? 'Start with your profile to unlock the next steps.'
      : 'Add more information to complete your profile.';

  return (
    <aside aria-label="Your progress and next steps" className="min-w-0">
      <Card className="overflow-hidden">
        <ProfileAvatarRing
          percent={journey.percent}
          displayName={profileState.profile.targetRole.trim() || 'Profile'}
          disabled={cleanupPending || savingProfile}
          images={profileState.images}
          onChangeImage={onChangeImage}
        />

        <CardContent className="flex flex-col gap-4 pt-4">
          <div className="text-center">
            <h3 className="text-base font-semibold tracking-tight text-foreground">{headingTitle}</h3>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{subtitle}</p>
          </div>

          <div className="grid grid-cols-3 divide-x divide-hairline rounded-xl border border-hairline bg-secondary/25 py-2.5 text-center">
            <div className="px-2">
              <p className="font-mono text-sm font-semibold tabular-nums text-foreground">{journey.percent}%</p>
              <p className="text-[11px] text-muted-foreground">Ready</p>
            </div>
            <div className="px-2">
              <p className="font-mono text-sm font-semibold tabular-nums text-foreground">{profileState.evidence.length}</p>
              <p className="text-[11px] text-muted-foreground">Achievements</p>
            </div>
            <div className="px-2">
              <p className="font-mono text-sm font-semibold tabular-nums text-foreground">{profileState.documents.length}</p>
              <p className="text-[11px] text-muted-foreground">Documents</p>
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Next steps</p>
            <ol className="flex flex-col gap-1.5">
              {journey.steps.map((step) => {
                const isNext = step.id === activeStepId;
                return (
                  <li
                    key={step.id}
                    className={`flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-sm ${
                      isNext ? 'bg-secondary/60 font-medium text-foreground' : 'text-muted-foreground'
                    }`}
                  >
                    {step.status === 'completed' ? (
                      <CheckCircle2 className="size-4 shrink-0 text-emerald-500" aria-hidden="true" />
                    ) : step.status === 'locked' ? (
                      <Lock className="size-4 shrink-0 opacity-60" aria-hidden="true" />
                    ) : (
                      <Circle className="size-4 shrink-0 text-primary" aria-hidden="true" />
                    )}
                    <span className={step.status === 'completed' ? 'text-foreground' : undefined}>
                      {step.label}
                    </span>
                  </li>
                );
              })}
            </ol>
          </div>

          <Button
            variant="glass-accent"
            className="w-full"
            disabled={cleanupPending}
            onClick={nextCta.onClick}
          >
            {nextCta.label}
          </Button>

          {journey.percent < 100 && journey.missingItems.length > 0 && (
            <div className="flex flex-col gap-1.5 border-t border-hairline pt-3">
              <p className="text-xs font-medium text-muted-foreground">Still to add</p>
              <ul className="flex flex-col gap-1 text-xs text-muted-foreground">
                {journey.missingItems.map((item) => (
                  <li key={item.id} className="flex items-center justify-between gap-2">
                    <span>{item.label}</span>
                    <span className="font-mono tabular-nums">+{item.weight}%</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </CardContent>
      </Card>
    </aside>
  );
}
