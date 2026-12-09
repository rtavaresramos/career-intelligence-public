type Availability = 'available' | 'downloadable' | 'downloading' | 'unavailable';
type DownloadProgress = 'detector-download' | 'translator-download';
type Progress = DownloadProgress | 'detecting' | 'translating';

interface ModelOptions {
  signal: AbortSignal;
}

interface LanguagePair {
  sourceLanguage: string;
  targetLanguage: 'en';
}

interface LanguageCandidate {
  detectedLanguage: string;
  confidence: number;
}

interface DetectorApi {
  availability(): Promise<Availability>;
  create(options: ModelOptions): Promise<{
    detect(text: string, options: Pick<ModelOptions, 'signal'>): Promise<LanguageCandidate[]>;
  }>;
}

interface TranslatorApi {
  availability(options: LanguagePair): Promise<Availability>;
  create(options: LanguagePair & ModelOptions): Promise<{
    translate(text: string, options: Pick<ModelOptions, 'signal'>): Promise<string>;
  }>;
}

export interface BrowserTranslationHost {
  Translator?: TranslatorApi;
  LanguageDetector?: DetectorApi;
  navigator?: { userActivation?: { isActive: boolean } };
}

export type TranslationResult =
  | { kind: 'translated'; text: string; sourceLanguage: string }
  | { kind: 'activation-required'; sourceLanguage: string }
  | { kind: 'already-english'; sourceLanguage: string }
  | { kind: 'unknown-language' }
  | { kind: 'unavailable' };

export function browserTranslationHost(): BrowserTranslationHost {
  return globalThis as unknown as BrowserTranslationHost;
}

export function supportsJobTranslation(host = browserTranslationHost()) {
  return typeof host.LanguageDetector?.availability === 'function'
    && typeof host.LanguageDetector.create === 'function'
    && typeof host.Translator?.availability === 'function'
    && typeof host.Translator.create === 'function';
}

export async function translateJobDescription(
  description: string,
  signal: AbortSignal,
  report: (phase: Progress) => void,
  host: BrowserTranslationHost = browserTranslationHost(),
  knownSourceLanguage?: string,
): Promise<TranslationResult> {
  const { LanguageDetector, Translator } = host;
  if (!LanguageDetector || !Translator) return { kind: 'unavailable' };
  let sourceLanguage = knownSourceLanguage;

  if (!sourceLanguage) {
    report('detecting');
    const detectionAvailability = await LanguageDetector.availability();
    signal.throwIfAborted();
    if (detectionAvailability === 'unavailable') return { kind: 'unavailable' };
    if (detectionAvailability !== 'available') report('detector-download');
    const detector = await LanguageDetector.create({ signal });
    report('detecting');
    const [candidate] = await detector.detect(description.trim().slice(0, 4_000), { signal });
    if (!candidate || !(candidate.confidence >= 0.7) || /^(?:und|mul|zxx)(?:-|$)/i.test(candidate.detectedLanguage)) {
      return { kind: 'unknown-language' };
    }
    sourceLanguage = candidate.detectedLanguage;
  }
  signal.throwIfAborted();
  if (/^en(?:-|$)/i.test(sourceLanguage)) return { kind: 'already-english', sourceLanguage };

  const options: LanguagePair = { sourceLanguage, targetLanguage: 'en' };
  const translatorAvailability = await Translator.availability(options);
  signal.throwIfAborted();
  if (translatorAvailability === 'unavailable') return { kind: 'unavailable' };
  if (translatorAvailability !== 'available') {
    // Downloading the detector or identifying the language can consume the initial user gesture.
    if (host.navigator?.userActivation?.isActive === false) {
      return { kind: 'activation-required', sourceLanguage };
    }
    report('translator-download');
  }
  try {
    const translator = await Translator.create({ ...options, signal });
    report('translating');
    const text = await translator.translate(description, { signal });
    if (!text.trim()) throw new Error('Empty translation');
    return { kind: 'translated', text, sourceLanguage };
  } catch (error) {
    // The browser may expire the gesture between the availability check and create().
    if (translatorAvailability !== 'available' && error instanceof DOMException && error.name === 'NotAllowedError'
        && host.navigator?.userActivation?.isActive === false) {
      return { kind: 'activation-required', sourceLanguage };
    }
    throw error;
  }
}
