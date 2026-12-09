import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@personal-platform/ui';
import { Lock } from 'lucide-react';
import * as React from 'react';

interface ProfileSourcesCardProps {
  unlocked: boolean;
  lockReason: string;
  enabledSourcesCount: number;
  totalSourcesCount: number;
  onActivateDefaultSources?: () => Promise<void>;
  onOpenSources: () => void;
}

export function ProfileSourcesCard({
  unlocked,
  lockReason,
  enabledSourcesCount,
  totalSourcesCount,
  onActivateDefaultSources,
  onOpenSources,
}: ProfileSourcesCardProps) {
  const [busy, setBusy] = React.useState(false);

  const handleActivate = async () => {
    if (!onActivateDefaultSources || busy) return;
    setBusy(true);
    try {
      await onActivateDefaultSources();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card aria-labelledby="profile-sources">
      <CardHeader className="gap-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle id="profile-sources">Job sources</CardTitle>
          {unlocked ? (
            <Badge variant={enabledSourcesCount > 0 ? 'default' : 'outline'} className="font-mono tabular-nums">
              {enabledSourcesCount}/{totalSourcesCount} active
            </Badge>
          ) : (
            <Badge variant="outline" className="gap-1 opacity-70">
              <Lock className="size-3" aria-hidden="true" />
              Locked
            </Badge>
          )}
        </div>
        <CardDescription>
          {unlocked
            ? enabledSourcesCount > 0
              ? 'Your job sources are configured and ready to track applications.'
              : 'Enable at least one source to unlock the Applications tab.'
            : lockReason}
        </CardDescription>
      </CardHeader>
      {unlocked && (
        <CardContent className="flex flex-wrap gap-2">
          {enabledSourcesCount === 0 && onActivateDefaultSources && (
            <Button variant="glass-accent" disabled={busy} onClick={() => void handleActivate()}>
              {busy ? 'Activating…' : 'Enable sources'}
            </Button>
          )}
          <Button variant="glass" onClick={onOpenSources}>
            {enabledSourcesCount > 0 ? 'Manage sources' : 'Configure sources'}
          </Button>
        </CardContent>
      )}
    </Card>
  );
}
