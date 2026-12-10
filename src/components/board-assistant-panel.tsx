import { Badge, Button, SidePanel, SidePanelContent, Textarea } from '@personal-platform/ui';
import { ExternalLink, Loader2, Send, Sparkles, Trash2 } from 'lucide-react';
import * as React from 'react';
import { getPersonalApi } from '../domain/personal-api-registry.ts';
import type { JobStatus } from '../domain/types.ts';
import { statusLabel } from './status-meta.ts';

interface MatchedJobRef {
  id: string;
  company: string;
  role: string;
  status: JobStatus;
}

interface BoardChatTurn {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  matchedJobs?: MatchedJobRef[];
  retrievalMode?: string;
}

const QUICK_PROMPTS = [
  'Did I already apply to any companies on my board or Drive history?',
  'Which submitted applications still need follow-up outreach?',
  'Which jobs on my board ask for FastAPI, LangGraph, or AI evals?',
  'Summarize my current active pipeline by stage.',
] as const;

export function BoardAssistantPanel({
  open,
  onOpenChange,
  onOpenJob,
  triggerRef,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onOpenJob: (id: string) => void;
  triggerRef?: React.RefObject<HTMLButtonElement | null>;
}) {
  const [turns, setTurns] = React.useState<BoardChatTurn[]>([]);
  const [input, setInput] = React.useState('');
  const [sending, setSending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const textareaRef = React.useRef<HTMLTextAreaElement>(null);
  const scrollRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (!open) return;
    const raf = window.requestAnimationFrame(() => {
      textareaRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(raf);
  }, [open]);

  React.useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [turns.length, sending]);

  const sendQuestion = async (overrideText?: string) => {
    const question = (overrideText ?? input).trim();
    if (!question || sending) return;

    const api = getPersonalApi();
    if (!api) {
      setError('Board Assistant requires local workspace mode.');
      return;
    }

    const userTurn: BoardChatTurn = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: question,
    };

    setSending(true);
    setError(null);
    if (!overrideText) setInput('');
    setTurns((prev) => [...prev, userTurn]);

    try {
      const history = turns.slice(-6).map((t) => ({ role: t.role, content: t.content }));
      const response = await api.askBoardAssistant({ message: question, history });
      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload?.reply) {
        throw new Error(payload?.error || 'Could not query your applications right now.');
      }
      const assistantTurn: BoardChatTurn = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        content: payload.reply,
        matchedJobs: Array.isArray(payload.matchedJobs) ? payload.matchedJobs : undefined,
        retrievalMode: payload.retrievalMode,
      };
      setTurns((prev) => [...prev, assistantTurn]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Board Assistant request failed.');
    } finally {
      setSending(false);
    }
  };

  return (
    <SidePanel open={open} onOpenChange={onOpenChange}>
      <SidePanelContent
        side="right"
        className="flex h-dvh flex-col p-0 sm:max-w-xl"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          textareaRef.current?.focus();
        }}
        onCloseAutoFocus={(event) => {
          const trigger = triggerRef?.current;
          if (!trigger?.isConnected) return;
          event.preventDefault();
          trigger.focus();
        }}
      >
        <div className="flex items-center justify-between gap-2 border-b border-hairline px-5 py-4 pr-12">
          <div className="min-w-0">
            <h2 className="flex items-center gap-2 text-base font-semibold">
              <Sparkles className="size-4 text-primary" aria-hidden="true" />
              Board Assistant
            </h2>
            <p className="truncate text-xs text-muted-foreground">
              Hybrid RAG across all saved jobs, outreach status &amp; Drive history
            </p>
          </div>
          {turns.length > 0 && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => {
                setTurns([]);
                setError(null);
              }}
              title="Clear board chat"
              aria-label="Clear board chat"
              className="h-7 px-2 text-xs text-muted-foreground"
            >
              <Trash2 className="size-3.5" aria-hidden="true" />
            </Button>
          )}
        </div>

        <div ref={scrollRef} className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {error && (
            <div className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
              {error}
            </div>
          )}

          {turns.length === 0 ? (
            <div className="space-y-4">
              <div className="rounded-xl border border-hairline bg-surface/60 p-4 text-xs text-muted-foreground">
                <p className="font-medium text-foreground">Ask anything across your entire pipeline.</p>
                <p className="mt-1 leading-relaxed">
                  Every saved job acts as a RAG document (company, role, stage, outreach status, stack/JD summary, and historical Drive companies).
                </p>
              </div>
              <div className="space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  Quick prompts
                </p>
                <div className="grid gap-2">
                  {QUICK_PROMPTS.map((prompt) => (
                    <Button
                      key={prompt}
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={sending}
                      onClick={() => void sendQuestion(prompt)}
                      className="h-auto justify-start whitespace-normal px-3 py-2 text-left text-xs font-normal"
                    >
                      {prompt}
                    </Button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            turns.map((turn) => (
              <div
                key={turn.id}
                className={`flex flex-col gap-2 ${turn.role === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[92%] whitespace-pre-wrap rounded-xl px-3.5 py-2.5 text-xs leading-relaxed ${
                    turn.role === 'user'
                      ? 'bg-primary/20 text-foreground'
                      : 'border border-hairline bg-surface-elevated text-foreground'
                  }`}
                >
                  {turn.content}
                </div>
                {turn.role === 'assistant' && turn.matchedJobs && turn.matchedJobs.length > 0 && (
                  <div className="flex max-w-[92%] flex-wrap items-center gap-1.5">
                    {turn.matchedJobs.map((job) => (
                      <Button
                        key={job.id}
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          onOpenChange(false);
                          onOpenJob(job.id);
                        }}
                        className="h-6 gap-1 rounded-full border border-hairline bg-surface/70 px-2 text-[11px] text-muted-foreground hover:text-foreground"
                      >
                        <span className="max-w-[140px] truncate">{job.company}</span>
                        <Badge variant="outline" className="h-4 px-1 text-[10px]">
                          {statusLabel(job.status)}
                        </Badge>
                        <ExternalLink className="size-2.5 shrink-0" aria-hidden="true" />
                      </Button>
                    ))}
                  </div>
                )}
              </div>
            ))
          )}

          {sending && (
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <Loader2 className="size-3.5 animate-spin text-primary" aria-hidden="true" />
              <span>Searching your saved applications…</span>
            </div>
          )}
        </div>

        <form
          onSubmit={(event) => {
            event.preventDefault();
            void sendQuestion();
          }}
          className="flex flex-col gap-2 border-t border-hairline bg-surface/40 px-5 py-3"
        >
          <div className="flex items-end gap-2">
            <Textarea
              ref={textareaRef}
              rows={2}
              value={input}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.shiftKey) {
                  event.preventDefault();
                  void sendQuestion();
                }
              }}
              placeholder="Ask about company status, stack fit, outreach, or prior applications…"
              disabled={sending}
              className="min-h-[44px] flex-1 resize-none text-sm"
            />
            <Button
              type="submit"
              size="icon"
              variant="glass-accent"
              disabled={sending || !input.trim()}
              aria-label="Send question"
            >
              {sending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
            </Button>
          </div>
        </form>
      </SidePanelContent>
    </SidePanel>
  );
}
