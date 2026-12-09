import type { PreferenceSignal } from '../domain/preferences.ts';
import type { JobApplication } from '../domain/types.ts';

export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
  key(index: number): string | null;
  readonly length: number;
}

export function getDefaultStorage(): KeyValueStorage | null {
  try {
    if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis && globalThis.localStorage) {
      return globalThis.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

export function cloneApplication(app: JobApplication): JobApplication {
  return { ...app, statusEvents: app.statusEvents.map((event) => ({ ...event })) };
}

export function cloneList(apps: JobApplication[]): JobApplication[] {
  return apps.map(cloneApplication);
}

export function createDemoId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export function sleepAbortable(ms: number, signal: AbortSignal): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new Error('Operation canceled by demo reset.'));
      return;
    }
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new Error('Operation canceled by demo reset.'));
    };
    signal.addEventListener('abort', onAbort, { once: true });
  });
}

export function clonePreferenceSignal(signal: PreferenceSignal): PreferenceSignal {
  return {
    ...signal,
    features: {
      ...signal.features,
      stacks: [...signal.features.stacks],
    },
  };
}

export function readDemoPreferenceSignals(
  storage: KeyValueStorage | null,
  storageKey: string,
): PreferenceSignal[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(storageKey);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return (parsed as PreferenceSignal[]).map(clonePreferenceSignal);
  } catch {
    return [];
  }
}

export function writeDemoPreferenceSignals(
  storage: KeyValueStorage | null,
  storageKey: string,
  signals: readonly PreferenceSignal[],
): void {
  if (!storage) return;
  try {
    storage.setItem(storageKey, JSON.stringify(signals));
  } catch {
    // Keep working in memory when browser storage quota is unavailable
  }
}
