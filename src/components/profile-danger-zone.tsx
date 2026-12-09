import { formatProfileSalary, formatProfileWork } from '../domain/profile-preferences.ts';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  MultiStepModal,
} from '@personal-platform/ui';
import { Trash2 } from 'lucide-react';
import { desiredPositions, type DocumentKind, type ProfileState } from '../domain/profile.ts';

const KIND_LABEL: Record<DocumentKind, string> = {
  cv: 'Resume',
  letter: 'Cover letter',
};

function summarizeProfileFields(state: ProfileState): string[] {
  const items: string[] = [];
  const positions = desiredPositions(state.profile);
  if (positions.length) items.push(`Desired positions: ${positions.join(' · ')}`);
  const salary = formatProfileSalary(state.profile);
  const work = formatProfileWork(state.profile);
  if (salary) items.push(`Salary range: ${salary}`);
  if (work) items.push(`Location and modality: ${work}`);
  if (state.profile.experience) items.push('Professional experience');
  if (state.profile.education) items.push('Academic background');
  if (state.profile.skills) items.push('Skills');
  if (state.profile.languages) items.push('Languages');
  return items;
}

export function ProfileDangerZone({
  busy,
  onRequestErase,
}: {
  busy: boolean;
  onRequestErase: () => void;
}) {
  return (
    <Card
      aria-labelledby="profile-danger-zone"
      className="border-destructive/35 bg-destructive/[0.04]"
    >
      <CardHeader>
        <CardTitle id="profile-danger-zone" className="text-destructive">
          Danger zone · Privacy and data
        </CardTitle>
        <CardDescription>
          Permanently delete your profile, achievements and deliverables, saved documents, preferences, and local analyses.        </CardDescription>
      </CardHeader>
      <CardContent>
        <Button
          variant="glass"
          disabled={busy}
          className="border-destructive/40 text-destructive hover:border-destructive/70 hover:bg-destructive/12"
          onClick={onRequestErase}
        >
          <Trash2 className="size-4" aria-hidden="true" />
          Delete profile and documents        </Button>
      </CardContent>
    </Card>
  );
}

export function ProfileEraseModal({
  state,
  busy,
  error,
  onClose,
  onCloseAutoFocus,
  onConfirm,
}: {
  state: ProfileState;
  busy: boolean;
  error: string;
  onClose: () => void;
  onCloseAutoFocus: (event: Event) => void;
  onConfirm: () => void;
}) {
  const profileFields = summarizeProfileFields(state);

  return (
    <MultiStepModal
      open
      onCloseAutoFocus={onCloseAutoFocus}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title="Delete profile and documents?"
      description="Review exactly what will be permanently deleted from this device."
      primaryLabel="Delete permanently"
      primaryTone="danger"
      cancelLabel="Cancel"
      onPrimary={onConfirm}
      busy={busy}
      error={error}
    >
      <div className="grid gap-3 pb-1 text-sm">
        {profileFields.length > 0 && (
          <section className="rounded-xl border border-destructive/25 bg-destructive/5 p-3">
            <p className="font-medium text-foreground">Saved profile</p>
            <ul className="mt-1.5 list-disc space-y-1 pl-5 text-muted-foreground">
              {profileFields.map((field) => (
                <li key={field} className="break-words">{field}</li>
              ))}
            </ul>
          </section>
        )}

        {state.evidence.length > 0 && (
          <section className="rounded-xl border border-destructive/25 bg-destructive/5 p-3">
            <div className="flex items-center justify-between gap-2">
              <p className="font-medium text-foreground">Achievements and deliverables</p>
              <Badge variant="outline">{state.evidence.length}</Badge>
            </div>
            <ul className="mt-1.5 list-disc space-y-1 pl-5 text-muted-foreground">
              {state.evidence.slice(0, 5).map((item) => (
                <li key={item.id} className="break-words">
                  {item.text.length > 90 ? `${item.text.slice(0, 90)}…` : item.text}
                </li>
              ))}
              {state.evidence.length > 5 && (
                <li>and {state.evidence.length - 5} more achievement(s).</li>
              )}
            </ul>
          </section>
        )}

        {state.documents.length > 0 && (
          <section className="rounded-xl border border-destructive/25 bg-destructive/5 p-3">
            <div className="flex items-center justify-between gap-2">
              <p className="font-medium text-foreground">Saved documents</p>
              <Badge variant="outline">{state.documents.length}</Badge>
            </div>
            <ul className="mt-1.5 list-disc space-y-1 pl-5 text-muted-foreground">
              {state.documents.map((doc) => (
                <li key={doc.id} className="break-words">
                  {doc.title} · {KIND_LABEL[doc.kind]} · Version {doc.version}
                </li>
              ))}
            </ul>
          </section>
        )}

        <p className="text-xs leading-relaxed text-muted-foreground">
          Learned preferences and saved analyses in the app will also be removed. To delete copies you downloaded, remove the files manually on your device.
        </p>
      </div>
    </MultiStepModal>
  );
}
