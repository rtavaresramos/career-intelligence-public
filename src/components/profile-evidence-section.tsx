import { Button, Card, CardContent, CardDescription, CardHeader, CardTitle, EmptyState } from '@personal-platform/ui';
import type { Evidence } from '../domain/profile.ts';
import { PROFILE_EVIDENCE_SECTION_ID } from './profile-section-focus.ts';

interface ProfileEvidenceSectionProps {
  evidence: Evidence[];
  busy: boolean;
  cleanupPending: boolean;
  onAdd: () => void;
  onEdit: (item: Evidence) => void;
  onRequestDelete: (item: Evidence) => void;
}

export function ProfileEvidenceSection({
  evidence,
  busy,
  cleanupPending,
  onAdd,
  onEdit,
  onRequestDelete,
}: ProfileEvidenceSectionProps) {
  return (
    <Card id={PROFILE_EVIDENCE_SECTION_ID} aria-labelledby="profile-evidence">
      <CardHeader className="flex-row flex-wrap items-start justify-between gap-3">
        <div className="grid min-w-0 gap-2">
          <CardTitle id="profile-evidence">Achievements and deliverables</CardTitle>
          <CardDescription>
            {evidence.length > 0
              ? 'You have achievements and deliverables ready to reuse in applications.'
              : 'Use real projects, deliverables, and outcomes to strengthen resumes, cover letters, and interviews.'}
          </CardDescription>
        </div>
        <Button
          variant="glass-accent"
          size="lg"
          className="shrink-0"
          disabled={cleanupPending}
          onClick={onAdd}
        >
          Add an achievement
        </Button>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {evidence.length === 0 ? (
          <EmptyState
            title="No saved achievements"
            description="Record a project, deliverable, or concrete result to strengthen your applications."
          />
        ) : (
          <ul className="divide-y divide-hairline">
            {evidence.map((item, index) => (
              <li className="flex flex-wrap items-start gap-x-4 gap-y-2 py-3 first:pt-0" key={item.id}>
                <p className="min-w-0 flex-[1_1_15rem] whitespace-pre-wrap break-words text-sm">{item.text}</p>
                <div className="flex flex-wrap gap-1">
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={busy || cleanupPending}
                    aria-label={`Edit achievement ${index + 1}`}
                    onClick={() => onEdit(item)}
                  >
                    Edit
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={busy || cleanupPending}
                    aria-label={`Delete achievement ${index + 1}`}
                    onClick={() => onRequestDelete(item)}
                  >
                    Delete
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
