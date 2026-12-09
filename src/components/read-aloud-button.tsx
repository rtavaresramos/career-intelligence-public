import { Button } from '@personal-platform/ui';
import { getPersonalApi } from '../domain/personal-api-registry.ts';
import { Loader2, Square, Volume2 } from 'lucide-react';
import * as React from 'react';

function cleanForSpeech(raw: string): string {
  return raw
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^\s*[-*•]\s+/gm, '')
    .replace(/\n{2,}/g, '. ')
    .replace(/\n/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function detectSpeechLang(text: string): { short: 'en' | 'pt' | 'de'; bcp47: string } {
  const sample = text.slice(0, 1200).toLowerCase();
  const germanHits = (sample.match(/\b(?:und|der|die|das|mit|für|wir|suchen|aufgaben|profil|erfahrung|deutsch)\b/g) ?? []).length;
  const ptHits = (sample.match(/\b(?:para|com|você|vaga|experiência|requisitos|responsabilidades|empresa|trabalho)\b/g) ?? []).length;
  const enHits = (sample.match(/\b(?:the|and|with|you|will|experience|requirements|responsibilities|team|role)\b/g) ?? []).length;
  if (germanHits >= 4 && germanHits > enHits) return { short: 'de', bcp47: 'de-DE' };
  if (ptHits >= 4 && ptHits > enHits) return { short: 'pt', bcp47: 'pt-BR' };
  return { short: 'en', bcp47: 'en-US' };
}

function pickBestBrowserVoice(voices: SpeechSynthesisVoice[], bcp47: string): SpeechSynthesisVoice | undefined {
  const prefix = bcp47.slice(0, 2).toLowerCase();
  const matching = voices.filter((v) => v.lang.toLowerCase().startsWith(prefix));
  if (!matching.length) return undefined;
  const preferredNames = [
    /google us english|google uk english|google português|google deutsch/i,
    /samantha.*enhanced|daniel.*enhanced|karen.*enhanced|luciana.*enhanced|anna.*enhanced/i,
    /natural|neural|premium|enhanced|siri/i,
    /samantha|daniel|ava|allison|serena|luciana|anna/i,
  ];
  for (const pattern of preferredNames) {
    const found = matching.find((v) => pattern.test(v.name));
    if (found) return found;
  }
  return matching.find((v) => v.lang.toLowerCase() === bcp47.toLowerCase()) ?? matching[0];
}

function chunkText(text: string, maxLen = 220): string[] {
  const sentences = text.split(/(?<=[.!?])\s+/);
  const chunks: string[] = [];
  let current = '';
  for (const sentence of sentences) {
    if (!sentence.trim()) continue;
    if (current && current.length + 1 + sentence.length > maxLen) {
      chunks.push(current.trim());
      current = sentence;
    } else {
      current = current ? `${current} ${sentence}` : sentence;
    }
  }
  if (current.trim()) chunks.push(current.trim());
  return chunks.length ? chunks : [text];
}

const audioCache = new Map<string, string>();
let stopActiveSpeaker: (() => void) | null = null;

export function ReadAloudButton({
  text,
  label = 'Read aloud',
  iconOnly = false,
}: {
  text: string;
  label?: string;
  iconOnly?: boolean;
}) {
  const [status, setStatus] = React.useState<'idle' | 'loading' | 'playing'>('idle');
  const activeRun = React.useRef(0);
  const audioRef = React.useRef<HTMLAudioElement | null>(null);
  const abortRef = React.useRef<AbortController | null>(null);

  const stop = React.useCallback(() => {
    activeRun.current += 1;
    abortRef.current?.abort();
    abortRef.current = null;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore cancellation errors
      }
    }
    setStatus('idle');
  }, []);

  React.useEffect(() => {
    stop();
    return stop;
  }, [text, stop]);

  if (!text.trim()) return null;

  const playBrowserFallback = (cleaned: string, bcp47: string, runId: number) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      if (activeRun.current === runId) setStatus('idle');
      return;
    }
    const synth = window.speechSynthesis;
    synth.cancel();
    const voice = pickBestBrowserVoice(synth.getVoices(), bcp47);
    const chunks = chunkText(cleaned);
    setStatus('playing');
    let idx = 0;
    const speakNext = () => {
      if (activeRun.current !== runId || idx >= chunks.length) {
        if (activeRun.current === runId) setStatus('idle');
        return;
      }
      const utterance = new SpeechSynthesisUtterance(chunks[idx]);
      utterance.lang = bcp47;
      if (voice) utterance.voice = voice;
      utterance.rate = 1.0;
      utterance.onend = () => {
        idx += 1;
        speakNext();
      };
      utterance.onerror = () => {
        if (activeRun.current === runId) setStatus('idle');
      };
      synth.speak(utterance);
    };
    speakNext();
  };

  const playAudioUrl = (url: string, runId: number) => {
    if (activeRun.current !== runId) return;
    const audio = new Audio(url);
    audioRef.current = audio;
    audio.onended = () => {
      if (activeRun.current === runId) setStatus('idle');
    };
    audio.onerror = () => {
      if (activeRun.current === runId) setStatus('idle');
    };
    setStatus('playing');
    void audio.play().catch(() => {
      if (activeRun.current === runId) setStatus('idle');
    });
  };

  const toggle = async () => {
    if (status !== 'idle') {
      stop();
      return;
    }
    if (stopActiveSpeaker && stopActiveSpeaker !== stop) {
      stopActiveSpeaker();
    }
    stopActiveSpeaker = stop;
    const cleaned = cleanForSpeech(text);
    if (!cleaned) return;
    const runId = ++activeRun.current;
    const lang = detectSpeechLang(cleaned);
    const cacheKey = `${lang.short}:${cleaned}`;

    const cachedUrl = audioCache.get(cacheKey);
    if (cachedUrl) {
      playAudioUrl(cachedUrl, runId);
      return;
    }

    const api = getPersonalApi();
    if (api) {
      setStatus('loading');
      const controller = new AbortController();
      abortRef.current = controller;
      try {
        const response = await api.fetchTtsAudio({ text: cleaned, language: lang.short }, controller.signal);
        if (activeRun.current !== runId) return;
        if (response.ok) {
          const blob = await response.blob();
          if (activeRun.current !== runId) return;
          const url = URL.createObjectURL(blob);
          audioCache.set(cacheKey, url);
          playAudioUrl(url, runId);
          return;
        }
      } catch {
        if (activeRun.current !== runId) return;
      }
    }
    playBrowserFallback(cleaned, lang.bcp47, runId);
  };

  return (
    <Button
      type="button"
      size="sm"
      variant={status === 'playing' ? 'glass-accent' : 'ghost'}
      onClick={() => void toggle()}
      aria-label={status === 'idle' ? label : 'Stop reading'}
      title={status === 'idle' ? label : 'Stop reading'}
      className={iconOnly ? 'size-6 p-0 text-muted-foreground hover:text-foreground' : 'h-8 gap-1.5 px-2.5 text-xs'}
    >
      {status === 'loading' ? (
        <>
          <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
          {!iconOnly && <span>Loading…</span>}
        </>
      ) : status === 'playing' ? (
        <>
          <Square className="size-3.5 fill-current" aria-hidden="true" />
          {!iconOnly && <span>Stop</span>}
        </>
      ) : (
        <>
          <Volume2 className="size-3.5" aria-hidden="true" />
          {!iconOnly && <span>Listen</span>}
        </>
      )}
    </Button>
  );
}
