import * as React from 'react';
import {
  Button,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@personal-platform/ui';
import {
  SOURCE_LANGUAGES,
  translateJobDescription,
  type SourceLanguage,
} from '../domain/job-translation.ts';
import { CI_TAP } from '../motion.ts';

const cache = new Map<string, string>();

export function JobDescriptionTranslation({ text }: { text: string }) {
  const formId = React.useId();
  const [source, setSource] = React.useState<SourceLanguage>('de');
  const [translated, setTranslated] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState('');

  async function handleTranslate() {
    if (busy || !text.trim()) return;
    const key = `${source}:${text}`;
    const cached = cache.get(key);
    if (cached) {
      setTranslated(cached);
      setError('');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const result = await translateJobDescription(text, source);
      cache.set(key, result);
      setTranslated(result);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not translate the job now. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="grid gap-3 border-t border-hairline pt-4" aria-label="Job translation">
      <div className="grid gap-3 sm:grid-cols-[minmax(0,14rem)_auto] sm:items-end">
        <div className="grid gap-1">
          <label id={`${formId}-source-label`} htmlFor={`${formId}-source`}>Source language</label>
          <Select value={source} onValueChange={(value) => {
            const next = SOURCE_LANGUAGES.find(item => item.code === value);
            if (!next) return;
            setSource(next.code);
            setTranslated('');
            setError('');
          }}>
            <SelectTrigger id={`${formId}-source`} aria-labelledby={`${formId}-source-label`}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {SOURCE_LANGUAGES.map(item => <SelectItem key={item.code} value={item.code}>{item.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <Button type="button" variant="glass" className={CI_TAP} disabled={busy} onClick={() => void handleTranslate()}>
          {busy ? 'Translating…' : translated ? 'Translate again' : 'Translate job to Portuguese'}
        </Button>
      </div>
      {busy && <p role="status">Translating the job description…</p>}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {translated && (
        <div className="grid gap-2 rounded-xl border border-hairline bg-surface-elevated/70 p-4">
          <h3 className="font-semibold">Portuguese translation</h3>
          <p className="ci-jd-body max-w-[75ch] whitespace-pre-wrap text-sm">{translated}</p>
          <p className="text-xs text-muted-foreground">
            Automatic translation via MyMemory. Analysis continues to use the original posting.
          </p>
        </div>
      )}
    </section>
  );
}
