import { Button, Card, CardContent, CardDescription, CardHeader, CardTitle } from '@personal-platform/ui';
import { Pencil } from 'lucide-react';

interface ProfileSummaryCardProps {
  positions: string[];
  salary: string;
  work: string;
  hasData: boolean;
  cleanupPending: boolean;
  onEdit: () => void;
}

export function ProfileSummaryCard({
  positions,
  salary,
  work,
  hasData,
  cleanupPending,
  onEdit,
}: ProfileSummaryCardProps) {
  const actionLabel = hasData ? 'Edit profile' : 'Create profile';

  return (
    <Card aria-labelledby="profile-summary">
      <CardHeader className="flex-row items-start justify-between gap-3">
        <div className="grid min-w-0 gap-1">
          <CardTitle id="profile-summary">Your profile</CardTitle>
          <CardDescription>
            {hasData
              ? 'Your preferences help rank jobs and inform analyses.'
              : 'Add your target roles, salary range, and work preferences.'}
          </CardDescription>
        </div>
        <Button
          variant="ghost"
          size="icon"
          aria-label={actionLabel}
          title={actionLabel}
          disabled={cleanupPending}
          onClick={onEdit}
        >
          <Pencil className="size-4" aria-hidden="true" />
        </Button>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {(positions.length > 0 || salary || work) && (
          <dl className="divide-y divide-hairline text-sm">
            {positions.length > 0 && (
              <div className="grid gap-1 py-3 first:pt-0">
                <dt className="text-muted-foreground">{positions.length === 1 ? 'Target role' : 'Target roles'}</dt>
                <dd className="font-medium text-foreground [overflow-wrap:anywhere]">
                  {positions.length === 1 ? positions[0] : (
                    <ul className="grid list-disc gap-1 pl-5">
                      {positions.map((position) => <li key={position}>{position}</li>)}
                    </ul>
                  )}
                </dd>
              </div>
            )}
            {salary && (
              <div className="grid gap-1 py-3 first:pt-0">
                <dt className="text-muted-foreground">Salary range</dt>
                <dd className="font-medium text-foreground">{salary}</dd>
              </div>
            )}
            {work && (
              <div className="grid gap-1 py-3 first:pt-0">
                <dt className="text-muted-foreground">Location and work arrangement</dt>
                <dd className="font-medium text-foreground [overflow-wrap:anywhere]">{work}</dd>
              </div>
            )}
          </dl>
        )}
      </CardContent>
    </Card>
  );
}
