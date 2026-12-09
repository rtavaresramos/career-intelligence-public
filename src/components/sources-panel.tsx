import { Badge, Banner, Button, Switch } from '@personal-platform/ui';
import * as React from 'react';
import sources from '../domain/job-sources.json';
import type { StorageRepository } from '../domain/types.ts';
import { CI_TAP, CiStatus } from '../motion.ts';

export interface SourcesPanelProps {
  repository: StorageRepository;
  onCapture: React.MouseEventHandler<HTMLButtonElement>;
  onPreferencesChange?: (preferences: Record<string, boolean>) => void;
  onError?: () => void;
}

const MODE_LABELS: Record<string, { label: string; hint: string }> = {
  'API/Feed oficial': { label: 'Official integration', hint: 'Available via official API or feed' },
  'Agregador/Alerta autorizado': { label: 'Authorized aggregator or alert', hint: 'Authorized access via aggregator or alert' },
  'Importação assistida': { label: 'Assisted import', hint: 'Review listings on this source' },
};

export function sourceSwitchLabel(name: string, enabled: boolean): string {
  return `${enabled ? 'Disable' : 'Enable'} source ${name}`;
}

interface PersistSourcePreferenceOptions {
  repository: StorageRepository;
  id: string;
  enabled: boolean;
  previous: boolean;
  onOptimistic: (enabled: boolean) => void;
  onPending: (pending: boolean) => void;
  onFailure: () => void;
}

export async function persistSourcePreference({
  repository,
  id,
  enabled,
  previous,
  onOptimistic,
  onPending,
  onFailure,
}: PersistSourcePreferenceOptions): Promise<boolean> {
  onOptimistic(enabled);
  onPending(true);
  try {
    await repository.setSourcePreference(id, enabled);
    return true;
  } catch {
    onOptimistic(previous);
    onFailure();
    return false;
  } finally {
    onPending(false);
  }
}

interface SourcesPanelViewProps {
  loading: boolean;
  loadFailed: boolean;
  preferences?: Record<string, boolean>;
  errors: Record<string, boolean>;
  pending: Record<string, boolean>;
  alertRef: React.RefObject<HTMLDivElement | null>;
  onCapture: React.MouseEventHandler<HTMLButtonElement>;
  onRetryLoad: () => void;
  prompt?: React.ReactNode;
  onToggle: (id: string, enabled: boolean) => void;
}

export function SourcesPanelView({
  loading,
  loadFailed,
  preferences,
  errors,
  pending,
  alertRef,
  onCapture,
  onRetryLoad,
  prompt,
  onToggle,
}: SourcesPanelViewProps) {
  const firstErrorId = Object.keys(errors).find((id) => errors[id]);

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h3 className="text-base font-semibold">Job sources</h3>
          <p className="text-sm text-muted-foreground">Choose which sources to include in your assisted import.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="glass-accent" className={CI_TAP} onClick={onCapture}>Add a job from a listing</Button>
        </div>
      </div>
      {prompt}
      {loading ? (
        <CiStatus label="Loading sources…" />
      ) : loadFailed || !preferences ? (
        <div role="alert" tabIndex={-1} ref={alertRef} className="rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <Banner variant="danger" dismissible={false} role={undefined} aria-live={undefined}>
            <div className="flex flex-wrap items-center gap-2">
              <span>Could not load sources.</span>
              <Button size="sm" variant="glass" className={CI_TAP} onClick={onRetryLoad}>Try again</Button>
            </div>
          </Banner>
        </div>
      ) : (
        <ul className="divide-y divide-hairline rounded-card border border-hairline bg-card">
          {sources.map((source) => {
            const modeMeta = MODE_LABELS[source.mode] ?? { label: source.mode, hint: '' };
            const enabled = preferences[source.id] ?? true;
            return (
              <li className="grid gap-2 px-4 py-3" key={source.id}>
                <div className="flex items-center justify-between gap-3">
                  <label htmlFor={`source-${source.id}`} className="min-w-0 font-medium [overflow-wrap:anywhere]">
                    {source.name}
                  </label>
                  <Badge id={`source-origin-${source.id}`} variant="outline" className="max-w-[9rem] shrink-0 whitespace-nowrap">
                    {modeMeta.label}
                  </Badge>
                </div>
                <div className="flex items-start justify-between gap-3">
                  {modeMeta.hint ? (
                    <span id={`source-mode-${source.id}`} className="min-w-0 flex-1 text-xs leading-relaxed text-muted-foreground [overflow-wrap:anywhere]">
                      {modeMeta.hint}
                    </span>
                  ) : (
                    <span className="min-w-0 flex-1" />
                  )}
                  <Switch
                    id={`source-${source.id}`}
                    className="ci-source-switch shrink-0 focus-visible:ring-ring data-[state=unchecked]:bg-card data-[state=unchecked]:hover:bg-card"
                    thumbClassName="data-[state=unchecked]:bg-foreground data-[state=checked]:bg-primary-foreground"
                    type="button"
                    aria-label={sourceSwitchLabel(source.name, enabled)}
                    aria-describedby={[`source-origin-${source.id}`, modeMeta.hint ? `source-mode-${source.id}` : null]
                      .filter(Boolean)
                      .join(' ')}
                    disabled={Boolean(pending[source.id])}
                    checked={enabled}
                    onCheckedChange={(next) => onToggle(source.id, next)}
                  />
                </div>
                {errors[source.id] && (
                  <div
                    role="alert"
                    tabIndex={-1}
                    ref={firstErrorId === source.id ? alertRef : undefined}
                    className="rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <Banner variant="danger" dismissible={false} role={undefined} aria-live={undefined}>
                      <div className="flex flex-wrap items-center gap-2">
                        <span>Could not save preference. Try again.</span>
                        <Button size="sm" variant="glass" className={CI_TAP} onClick={() => onToggle(source.id, !enabled)}>
                          Try again
                        </Button>
                      </div>
                    </Banner>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export function SourcesPanel({ repository, onCapture, onPreferencesChange, onError }: SourcesPanelProps) {
  const [preferences, setPreferences] = React.useState<Record<string, boolean>>();
  const [loading, setLoading] = React.useState(true);
  const [reload, setReload] = React.useState(0);
  const [pending, setPending] = React.useState<Record<string, boolean>>({});
  const [errors, setErrors] = React.useState<Record<string, boolean>>({});
  const alertRef = React.useRef<HTMLDivElement>(null);
  const onErrorRef = React.useRef(onError);
  onErrorRef.current = onError;

  const loadFailed = !loading && !preferences;
  const hasError = loadFailed || Object.values(errors).some(Boolean);

  React.useEffect(() => {
    let active = true;
    repository.listSourcePreferences().then(
      (preferences) => {
        if (!active) return;
        setPreferences(preferences);
        onPreferencesChange?.(preferences);
        setLoading(false);
      },
      () => {
        if (active) setLoading(false);
      },
    );
    return () => { active = false; };
  }, [repository, reload, onPreferencesChange]);

  React.useEffect(() => {
    if (loadFailed) onErrorRef.current?.();
  }, [loadFailed]);

  React.useEffect(() => {
    if (hasError) alertRef.current?.focus();
  }, [hasError, loadFailed, errors]);

  const save = async (id: string, enabled: boolean) => {
    if (pending[id]) return;
    const previous = preferences?.[id] ?? true;
    setErrors((current) => ({ ...current, [id]: false }));
    const saved = await persistSourcePreference({
      repository,
      id,
      enabled,
      previous,
      onOptimistic: (value) => setPreferences((current) => ({ ...(current ?? {}), [id]: value })),
      onPending: (value) => setPending((current) => ({ ...current, [id]: value })),
      onFailure: () => {
        setErrors((current) => ({ ...current, [id]: true }));
        onErrorRef.current?.();
      },
    });
    if (saved) onPreferencesChange?.({ ...(preferences ?? {}), [id]: enabled });
  };

  return (
    <SourcesPanelView
      loading={loading}
      loadFailed={loadFailed}
      preferences={preferences}
      errors={errors}
      pending={pending}
      alertRef={alertRef}
      onCapture={onCapture}
      onRetryLoad={() => {
        setLoading(true);
        setPreferences(undefined);
        setReload((current) => current + 1);
      }}
      onToggle={(id, enabled) => void save(id, enabled)}
    />
  );
}
