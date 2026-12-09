export const TRANSLATION_TARGET = 'pt-BR';
export const MYMEMORY_MAX_BYTES = 450;

export const SOURCE_LANGUAGES = [
  { code: 'de', label: 'German' },
  { code: 'en', label: 'English' },
  { code: 'fr', label: 'French' },
  { code: 'es', label: 'Spanish' },
  { code: 'it', label: 'Italian' },
  { code: 'nl', label: 'Dutch' },
] as const;

export type SourceLanguage = typeof SOURCE_LANGUAGES[number]['code'];

export interface TranslationChunk {
  text: string;
  joiner: string;
}

const encoder = new TextEncoder();

export function byteLength(value: string): number {
  return encoder.encode(value).length;
}

export function splitForTranslation(text: string, maxBytes = MYMEMORY_MAX_BYTES): TranslationChunk[] {
  const normalized = text.replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];

  const chunks: TranslationChunk[] = [];

  const paragraphMatches = [...normalized.matchAll(/\n{2,}/g)];
  const paragraphs: { text: string; separator: string }[] = [];
  let cursor = 0;
  for (const match of paragraphMatches) {
    paragraphs.push({ text: normalized.slice(cursor, match.index), separator: match[0] });
    cursor = match.index + match[0].length;
  }
  paragraphs.push({ text: normalized.slice(cursor), separator: '' });

  for (const paragraph of paragraphs) {
    const paragraphText = paragraph.text.trim();
    if (!paragraphText) continue;
    const startIndex = chunks.length;

    if (byteLength(paragraphText) <= maxBytes) {
      chunks.push({ text: paragraphText, joiner: ' ' });
    } else {
      const sentences = paragraphText.split(/(?<=[.!?])\s+/).filter(Boolean);
      let current = '';
      for (const sentence of sentences) {
        if (byteLength(sentence) <= maxBytes) {
          if (current && byteLength(current) + 1 + byteLength(sentence) > maxBytes) {
            chunks.push({ text: current.trim(), joiner: ' ' });
            current = '';
          }
          current = current ? `${current} ${sentence}` : sentence;
          continue;
        }
        if (current) {
          chunks.push({ text: current.trim(), joiner: ' ' });
          current = '';
        }
        let line = '';
        for (const word of sentence.split(/\s+/).filter(Boolean)) {
          if (byteLength(word) > maxBytes) {
            if (line) { chunks.push({ text: line, joiner: ' ' }); line = ''; }
            let part = '';
            for (const char of Array.from(word)) {
              if (part && byteLength(part + char) > maxBytes) {
                chunks.push({ text: part, joiner: '' });
                part = '';
              }
              part += char;
            }
            if (part) line = part;
            continue;
          }
          if (line && byteLength(line) + 1 + byteLength(word) > maxBytes) {
            chunks.push({ text: line, joiner: ' ' });
            line = '';
          }
          line = line ? `${line} ${word}` : word;
        }
        if (line) chunks.push({ text: line, joiner: ' ' });
      }
      if (current) chunks.push({ text: current.trim(), joiner: ' ' });
    }

    if (chunks.length > startIndex) {
      chunks[chunks.length - 1].joiner = paragraph.separator || '';
    }
  }

  return chunks;
}

export function buildTranslationUrl(chunk: string, source: SourceLanguage): URL {
  const url = new URL('https://api.mymemory.translated.net/get');
  url.searchParams.set('q', chunk);
  url.searchParams.set('langpair', `${source}|${TRANSLATION_TARGET}`);
  return url;
}

export function parseTranslationResponse(payload: unknown): string {
  if (!payload || typeof payload !== 'object') throw new Error('Invalid response from translation service.');
  const data = payload as { quotaFinished?: boolean; responseStatus?: number; responseData?: { translatedText?: unknown } };
  if (data.quotaFinished) throw new Error('The free daily MyMemory quota has been reached. Try again tomorrow.');
  if (data.responseStatus !== 200 || typeof data.responseData?.translatedText !== 'string' || !data.responseData.translatedText.trim()) {
    throw new Error('The translation service did not return a result. Try again.');
  }
  return data.responseData.translatedText;
}

export async function translateJobDescription(
  text: string,
  source: SourceLanguage,
  fetchImpl: typeof fetch = fetch,
): Promise<string> {
  const chunks = splitForTranslation(text);
  if (!chunks.length) return '';
  const translated: string[] = [];
  for (const chunk of chunks) {
    const response = await fetchImpl(buildTranslationUrl(chunk.text, source));
    if (!response.ok) throw new Error('Could not translate the job now. Try again.');
    translated.push(parseTranslationResponse(await response.json()) + (chunk.joiner ?? ''));
  }
  return translated.join('');
}
