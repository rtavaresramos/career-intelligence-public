import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle } from '@personal-platform/ui';
import { SlidersHorizontal } from 'lucide-react';
import * as React from 'react';
import {
  DIMENSION_LABELS,
  summarizePreferences,
  type PreferenceSignal,
} from '../domain/preferences.ts';
import { profileSalaryFloor, type ProfilePreferences } from '../domain/profile-preferences.ts';
import type { Profile } from '../domain/profile.ts';
import { CI_TAP } from '../motion.ts';
import { PreferencesPanel } from './preferences-panel.tsx';

export interface ProfileTriagePreferencesCardProps {
  signals: PreferenceSignal[];
  declaredProfile?: ProfilePreferences & Partial<Pick<Profile, 'salaryRange' | 'salaryPreference'>>;
  onUndoSignal?: (id: string) => Promise<void>;
  onResetAll?: () => Promise<void>;
}

export function ProfileTriagePreferencesCard({
  signals,
  declaredProfile,
  onUndoSignal,
  onResetAll,
}: ProfileTriagePreferencesCardProps) {
  const [open, setOpen] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [statusMessage, setStatusMessage] = React.useState<string | null>(null);
  const triggerRef = React.useRef<HTMLButtonElement>(null);

  const declaredSalary = React.useMemo(
    () => profileSalaryFloor(declaredProfile),
    [declaredProfile],
  );
  const weights = React.useMemo(() => summarizePreferences(signals), [signals]);

  const handleUndo = async (id: string) => {
    if (!onUndoSignal) return;
    setBusy(true);
    try {
      await onUndoSignal(id);
      setStatusMessage('Choice removed from preferences.');
    } catch {
      setStatusMessage('Could not update your preferences. Try again.');
    } finally {
      setBusy(false);
    }
  };

  const handleResetAll = async () => {
    if (!onResetAll) return;
    setBusy(true);
    try {
      await onResetAll();
      setStatusMessage('Learned preferences cleared.');
    } catch {
      setStatusMessage('Could not update your preferences. Try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Card aria-labelledby="profile-learned-preferences">
        <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
          <div className="grid min-w-0 gap-1">
            <CardTitle id="profile-learned-preferences" className="flex items-center gap-2">
              <SlidersHorizontal className="size-4 text-primary" aria-hidden="true" />
              Learned triage preferences
              {signals.length > 0 && (
                <Badge variant="secondary" count={signals.length} />
              )}
            </CardTitle>
            <CardDescription>
              Ranking signals learned from accepting or rejecting jobs in To review.
            </CardDescription>
          </div>
          <Button
            ref={triggerRef}
            type="button"
            variant="glass"
            size="sm"
            className={CI_TAP}
            onClick={() => setOpen(true)}
          >
            Manage ({signals.length})
          </Button>
        </CardHeader>

        <CardContent className="flex flex-col gap-2 text-xs">
          {signals.length === 0 ? (
            <p className="text-muted-foreground">
              No triage signals recorded yet. Accept or reject jobs in To review to train ranking weights automatically.
            </p>
          ) : weights.length === 0 ? (
            <p className="text-muted-foreground">
              {signals.length} choice(s) recorded — current accepts and rejections balance out.
            </p>
          ) : (
            <ul className="flex flex-wrap gap-1.5">
              {weights.slice(0, 6).map((item) => (
                <li key={`${item.dimension}:${item.value}`}>
                  <Badge variant={item.weight > 0 ? 'accent' : 'outline'} className="text-[11px] font-normal">
                    {DIMENSION_LABELS[item.dimension]}: {item.label} ({item.weight > 0 ? `+${item.weight}` : item.weight})
                  </Badge>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <PreferencesPanel
        open={open}
        signals={signals}
        declaredSalary={declaredSalary}
        busy={busy}
        statusMessage={statusMessage}
        onOpenChange={setOpen}
        triggerRef={triggerRef}
        onUndoSignal={handleUndo}
        onResetAll={handleResetAll}
      />
    </>
  );
}
