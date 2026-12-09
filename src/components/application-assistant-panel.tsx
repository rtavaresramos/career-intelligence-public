import {
  Badge,
  Banner,
  Button,
  Input,
  SidePanel,
  SidePanelContent,
  Textarea,
} from '@personal-platform/ui';
import {
  BookmarkPlus,
  Building2,
  Check,
  Copy,
  Globe,
  ImagePlus,
  Loader2,
  MessageSquare,
  Plus,
  Send,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import * as React from 'react';
import type { JobApplication } from '../domain/types.ts';
import { getPersonalApi } from '../domain/personal-api-registry.ts';

export interface QaBankEntry {
  id: string;
  scope: 'general' | 'company_attached';
  applicationId: string | null;
  company: string | null;
  question: string;
  answer: string;
  createdAt: string;
  updatedAt: string;
}

interface ChatMessage {
  id: string;
  applicationId: string;
  role: 'user' | 'assistant';
  content: string;
  extractedText?: string | null;
  imageDataUrl?: string | null;
  createdAt: string;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Could not read image file.'));
    reader.readAsDataURL(file);
  });
}

export function ApplicationAssistantPanel({
  job,
  open,
  onOpenChange,
  draftPrompt,
  onDraftPromptConsumed,
}: {
  job: JobApplication;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  draftPrompt?: string | null;
  onDraftPromptConsumed?: () => void;
}) {
  const [tab, setTab] = React.useState<'chat' | 'qa'>('chat');
  const [messages, setMessages] = React.useState<ChatMessage[]>([]);
  const [qaItems, setQaItems] = React.useState<QaBankEntry[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [sending, setSending] = React.useState(false);
  const [pendingUserText, setPendingUserText] = React.useState<string | null>(null);
  const [pendingUserImage, setPendingUserImage] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [input, setInput] = React.useState('');
  const [imageDataUrl, setImageDataUrl] = React.useState<string | null>(null);
  const [copiedId, setCopiedId] = React.useState<string | null>(null);
  const [savedNoticeId, setSavedNoticeId] = React.useState<string | null>(null);
  const [qaSearch, setQaSearch] = React.useState('');
  const [showAddQa, setShowAddQa] = React.useState(false);
  const [newQaScope, setNewQaScope] = React.useState<'general' | 'company_attached'>('general');
  const [newQaQuestion, setNewQaQuestion] = React.useState('');
  const [newQaAnswer, setNewQaAnswer] = React.useState('');
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const scrollRef = React.useRef<HTMLDivElement>(null);
  const textareaRef = React.useRef<HTMLTextAreaElement>(null);

  React.useEffect(() => {
    if (!open || !draftPrompt) return;
    setTab('chat');
    setInput(draftPrompt);
    onDraftPromptConsumed?.();
  }, [open, draftPrompt, onDraftPromptConsumed]);

  React.useEffect(() => {
    if (!open || tab !== 'chat') return;
    const raf = window.requestAnimationFrame(() => {
      textareaRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(raf);
  }, [open, tab]);

  React.useEffect(() => {
    if (!open || !job.id) return;
    let canceled = false;
    setLoading(true);
    setError(null);
    const api = getPersonalApi();
    if (!api) {
      setError('Assistant requires local mode.');
      setLoading(false);
      return;
    }
    api.fetchAssistant(job.id)
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error('Assistant requires local mode.'))))
      .then((data) => {
        if (canceled) return;
        setMessages(Array.isArray(data?.messages) ? data.messages : []);
        setQaItems(Array.isArray(data?.qaItems) ? data.qaItems : []);
      })
      .catch((err) => {
        if (!canceled) setError(err instanceof Error ? err.message : 'Could not load assistant.');
      })
      .finally(() => {
        if (!canceled) setLoading(false);
      });
    return () => { canceled = true; };
  }, [open, job.id]);

  React.useEffect(() => {
    if (tab === 'chat' && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages.length, tab, sending]);

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(key);
      window.setTimeout(() => setCopiedId((cur) => (cur === key ? null : cur)), 1600);
    } catch {
      // Ignore clipboard restrictions
    }
  };

  const handlePaste = async (event: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = event.clipboardData?.items;
    if (!items) return;
    for (const item of items) {
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (!file) continue;
        event.preventDefault();
        try {
          const dataUrl = await readFileAsDataUrl(file);
          setImageDataUrl(dataUrl);
          setError(null);
        } catch {
          setError('Could not read pasted image.');
        }
        return;
      }
    }
  };

  const sendPrompt = async (override?: { message: string; style?: 'shorter' | 'human' }) => {
    const textToSend = (override?.message ?? input).trim();
    const imgToSend = override ? null : imageDataUrl;
    if ((!textToSend && !imgToSend) || sending) return;

    setSending(true);
    setPendingUserText(textToSend || 'Answer the form questions from this screenshot.');
    setPendingUserImage(imgToSend);
    setError(null);
    if (!override) {
      setInput('');
      setImageDataUrl(null);
    }

    try {
      const api = getPersonalApi();
      if (!api) throw new Error('Assistant requires local mode.');
      const response = await api.sendAssistantMessage(job.id, {
        message: textToSend,
        imageDataUrl: imgToSend,
        style: override?.style ?? null,
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload?.assistantMessage) {
        throw new Error(payload?.error || 'Assistant could not answer right now.');
      }
      setMessages((prev) => [...prev, payload.userMessage, payload.assistantMessage]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Assistant request failed.');
    } finally {
      setSending(false);
      setPendingUserText(null);
      setPendingUserImage(null);
    }
  };

  const saveAnswerToBank = async (
    messageId: string,
    scope: 'general' | 'company_attached',
    question: string,
    answer: string,
  ) => {
    setError(null);
    try {
      const api = getPersonalApi();
      if (!api) throw new Error('Assistant requires local mode.');
      const response = await api.saveQaBankEntry({
        scope,
        applicationId: scope === 'company_attached' ? job.id : null,
        company: scope === 'company_attached' ? job.company : null,
        question,
        answer,
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload?.item) {
        throw new Error(payload?.error || 'Could not save Q&A entry.');
      }
      setQaItems((prev) => [payload.item, ...prev]);
      setSavedNoticeId(`${messageId}:${scope}`);
      window.setTimeout(() => setSavedNoticeId((cur) => (cur === `${messageId}:${scope}` ? null : cur)), 2000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save Q&A entry.');
    }
  };

  const deleteQa = async (id: string) => {
    try {
      const api = getPersonalApi();
      if (api) await api.deleteQaBankEntry(id);
      setQaItems((prev) => prev.filter((item) => item.id !== id));
    } catch {
      // Ignore
    }
  };

  const clearChat = async () => {
    try {
      const api = getPersonalApi();
      if (api) await api.clearAssistantHistory(job.id);
      setMessages([]);
    } catch {
      // Ignore
    }
  };

  const filteredQa = qaItems.filter((item) => {
    const q = qaSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      item.question.toLowerCase().includes(q)
      || item.answer.toLowerCase().includes(q)
      || (item.company ?? '').toLowerCase().includes(q)
    );
  });
  const companyQa = filteredQa.filter((item) => item.scope === 'company_attached');
  const generalQa = filteredQa.filter((item) => item.scope === 'general');

  return (
    <SidePanel open={open} onOpenChange={onOpenChange}>
      <SidePanelContent
        side="right"
        className="flex h-dvh flex-col p-0 sm:max-w-xl"
        onOpenAutoFocus={(event) => {
          if (tab === 'chat') {
            event.preventDefault();
            textareaRef.current?.focus();
          }
        }}
      >
        <div className="flex items-center justify-between gap-2 border-b border-hairline px-5 py-4 pr-12">
          <div className="min-w-0">
            <h2 className="flex items-center gap-2 text-base font-semibold">
              <Sparkles className="size-4 text-primary" aria-hidden="true" />
              Application Assistant
            </h2>
            <p className="truncate text-xs text-muted-foreground">
              {job.role} · {job.company} · Local AI + macOS OCR ($0)
            </p>
          </div>
          {tab === 'chat' && messages.length > 0 && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => void clearChat()}
              title="Clear chat for this job"
              className="h-7 px-2 text-xs text-muted-foreground"
            >
              <Trash2 className="size-3.5" aria-hidden="true" />
            </Button>
          )}
        </div>

        <div className="flex items-center gap-1 border-b border-hairline px-5 py-2 text-xs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'chat'}
            onClick={() => setTab('chat')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-medium transition-colors ${tab === 'chat' ? 'bg-primary/20 text-foreground' : 'text-muted-foreground hover:text-foreground'}`}
          >
            <MessageSquare className="size-3.5" aria-hidden="true" />
            Chat
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'qa'}
            onClick={() => setTab('qa')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-medium transition-colors ${tab === 'qa' ? 'bg-primary/20 text-foreground' : 'text-muted-foreground hover:text-foreground'}`}
          >
            <BookmarkPlus className="size-3.5" aria-hidden="true" />
            Saved Q&amp;A ({qaItems.length})
          </button>
        </div>

        {error && (
          <div className="px-5 pt-3">
            <Banner variant="danger" dismissible onDismiss={() => setError(null)}>
              {error}
            </Banner>
          </div>
        )}

        {tab === 'chat' ? (
          <>
            <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto px-5 py-4">
              {loading ? (
                <p className="text-sm text-muted-foreground">Loading assistant…</p>
              ) : messages.length === 0 && !pendingUserText ? (
                <div className="grid gap-3 rounded-xl border border-hairline bg-surface/50 p-4 text-sm text-muted-foreground">
                  <p className="font-medium text-foreground">
                    Paste a screenshot (<kbd className="rounded border border-hairline px-1 py-0.5 text-xs">Cmd+V</kbd>) or type any application question.
                  </p>
                  <p className="text-xs leading-relaxed">
                    Uses Apple Vision OCR to read form screenshots locally and answers with your local Ollama model grounded in your CV, RAG evidence, salary rules, and saved Q&amp;A bank.
                  </p>
                </div>
              ) : (
                messages.map((msg, idx) => {
                  const prevUser = msg.role === 'assistant' ? messages[idx - 1] : null;
                  const inferredQuestion = prevUser
                    ? (prevUser.extractedText ? prevUser.extractedText.split('\n').slice(0, 2).join(' ') : prevUser.content)
                    : `Question for ${job.company}`;
                  const isLatestAssistant = msg.role === 'assistant' && idx === messages.length - 1;

                  return (
                    <div
                      key={msg.id}
                      className={`grid gap-2 rounded-xl border p-3.5 text-sm ${
                        msg.role === 'user'
                          ? 'ml-6 border-primary/25 bg-primary/10'
                          : 'mr-2 border-hairline bg-surface/70'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                        <span className="font-semibold text-foreground">
                          {msg.role === 'user' ? 'You' : 'Local Assistant'}
                        </span>
                      </div>
                      {msg.imageDataUrl && (
                        <img
                          src={msg.imageDataUrl}
                          alt="Uploaded form screenshot"
                          className="max-h-56 w-auto rounded-lg border border-hairline object-contain"
                        />
                      )}
                      <p className="whitespace-pre-line leading-relaxed text-foreground">{msg.content}</p>
                      {msg.extractedText && (
                        <details className="rounded-lg border border-hairline bg-background/40 px-2.5 py-1.5 text-xs text-muted-foreground">
                          <summary className="cursor-pointer font-medium">OCR text from screenshot</summary>
                          <p className="mt-1.5 whitespace-pre-line">{msg.extractedText}</p>
                        </details>
                      )}
                      {msg.role === 'assistant' && (
                        <div className="flex flex-wrap items-center gap-1.5 pt-1">
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => void copyText(msg.id, msg.content)}
                            className="h-7 gap-1 px-2 text-xs"
                          >
                            {copiedId === msg.id ? <Check className="size-3 text-emerald-400" /> : <Copy className="size-3" />}
                            {copiedId === msg.id ? 'Copied' : 'Copy'}
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => void saveAnswerToBank(msg.id, 'general', inferredQuestion, msg.content)}
                            className="h-7 gap-1 px-2 text-xs"
                          >
                            <Globe className="size-3" />
                            {savedNoticeId === `${msg.id}:general` ? 'Saved!' : 'Save General'}
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => void saveAnswerToBank(msg.id, 'company_attached', inferredQuestion, msg.content)}
                            className="h-7 gap-1 px-2 text-xs"
                          >
                            <Building2 className="size-3" />
                            {savedNoticeId === `${msg.id}:company_attached` ? 'Saved!' : `Save for ${job.company}`}
                          </Button>
                          {isLatestAssistant && !sending && (
                            <>
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                onClick={() => void sendPrompt({ message: 'Make your previous answer shorter and more concise.', style: 'shorter' })}
                                className="h-7 px-2 text-xs text-muted-foreground"
                              >
                                Shorter
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                onClick={() => void sendPrompt({ message: 'Humanize your previous answer so it sounds more natural and direct.', style: 'human' })}
                                className="h-7 px-2 text-xs text-muted-foreground"
                              >
                                More human
                              </Button>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
              {pendingUserText && (
                <div className="ml-6 grid gap-2 rounded-xl border border-primary/25 bg-primary/10 p-3.5 text-sm">
                  <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                    <span className="font-semibold text-foreground">You</span>
                  </div>
                  {pendingUserImage && (
                    <img
                      src={pendingUserImage}
                      alt="Sending screenshot"
                      className="max-h-56 w-auto rounded-lg border border-hairline object-contain"
                    />
                  )}
                  <p className="whitespace-pre-line leading-relaxed text-foreground">{pendingUserText}</p>
                </div>
              )}
              {sending && (
                <div className="flex items-center gap-2 rounded-xl border border-hairline bg-surface/50 p-3 text-xs text-muted-foreground">
                  <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                  Reading context &amp; drafting answer locally…
                </div>
              )}
            </div>

            <form
              onSubmit={(event) => {
                event.preventDefault();
                void sendPrompt();
              }}
              className="grid gap-2 border-t border-hairline px-5 py-3"
            >
              {imageDataUrl && (
                <div className="relative inline-flex w-fit items-center gap-2 rounded-lg border border-hairline bg-surface p-1.5">
                  <img src={imageDataUrl} alt="Pasted form screenshot" className="max-h-20 rounded object-contain" />
                  <button
                    type="button"
                    onClick={() => setImageDataUrl(null)}
                    aria-label="Remove screenshot"
                    className="rounded-full bg-background/80 p-1 text-muted-foreground hover:text-foreground"
                  >
                    <X className="size-3.5" />
                  </button>
                </div>
              )}
              <div className="flex items-end gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={async (event) => {
                    const file = event.target.files?.[0];
                    if (!file) return;
                    try {
                      setImageDataUrl(await readFileAsDataUrl(file));
                    } catch {
                      setError('Could not read image.');
                    }
                    event.target.value = '';
                  }}
                />
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  onClick={() => fileInputRef.current?.click()}
                  title="Attach form screenshot"
                  aria-label="Attach form screenshot"
                  disabled={sending}
                >
                  <ImagePlus className="size-4" />
                </Button>
                <Textarea
                  ref={textareaRef}
                  rows={2}
                  value={input}
                  onChange={(event) => setInput(event.target.value)}
                  onPaste={(event) => void handlePaste(event)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' && !event.shiftKey) {
                      event.preventDefault();
                      void sendPrompt();
                    }
                  }}
                  placeholder="Paste screenshot (Cmd+V) or ask how to answer a question…"
                  disabled={sending}
                  className="min-h-[44px] flex-1 resize-none text-sm"
                />
                <Button
                  type="submit"
                  size="icon"
                  variant="glass-accent"
                  disabled={sending || (!input.trim() && !imageDataUrl)}
                  aria-label="Send"
                >
                  {sending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
                </Button>
              </div>
            </form>
          </>
        ) : (
          <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
            <div className="flex items-center gap-2">
              <Input
                value={qaSearch}
                onChange={(event) => setQaSearch(event.target.value)}
                placeholder="Search saved questions & answers…"
                className="flex-1 text-sm"
              />
              <Button
                type="button"
                size="sm"
                variant="glass"
                onClick={() => setShowAddQa((v) => !v)}
                className="shrink-0 gap-1 text-xs"
              >
                <Plus className="size-3.5" />
                Add
              </Button>
            </div>

            {showAddQa && (
              <form
                onSubmit={async (event) => {
                  event.preventDefault();
                  if (!newQaQuestion.trim() || !newQaAnswer.trim()) return;
                  await saveAnswerToBank('manual', newQaScope, newQaQuestion, newQaAnswer);
                  setNewQaQuestion('');
                  setNewQaAnswer('');
                  setShowAddQa(false);
                }}
                className="grid gap-2.5 rounded-xl border border-hairline bg-surface/60 p-3 text-sm"
              >
                <div className="flex items-center gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => setNewQaScope('general')}
                    className={`rounded-md px-2.5 py-1 font-medium ${newQaScope === 'general' ? 'bg-primary/20 text-foreground' : 'text-muted-foreground'}`}
                  >
                    General
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewQaScope('company_attached')}
                    className={`rounded-md px-2.5 py-1 font-medium ${newQaScope === 'company_attached' ? 'bg-primary/20 text-foreground' : 'text-muted-foreground'}`}
                  >
                    {job.company} only
                  </button>
                </div>
                <Input
                  value={newQaQuestion}
                  onChange={(e) => setNewQaQuestion(e.target.value)}
                  placeholder="Question (e.g. What is your main tech stack?)"
                />
                <Textarea
                  rows={3}
                  value={newQaAnswer}
                  onChange={(e) => setNewQaAnswer(e.target.value)}
                  placeholder="Your reusable answer…"
                />
                <div className="flex justify-end gap-2">
                  <Button type="button" size="sm" variant="ghost" onClick={() => setShowAddQa(false)}>Cancel</Button>
                  <Button type="submit" size="sm" variant="glass-accent">Save to bank</Button>
                </div>
              </form>
            )}

            {companyQa.length > 0 && (
              <section className="grid gap-2">
                <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  <Building2 className="size-3.5" />
                  For {job.company} ({companyQa.length})
                </h3>
                {companyQa.map((item) => (
                  <div key={item.id} className="grid gap-1.5 rounded-xl border border-hairline bg-surface/60 p-3 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-semibold text-foreground">{item.question}</p>
                      <Badge variant="outline" className="shrink-0 text-[10px]">Company</Badge>
                    </div>
                    <p className="whitespace-pre-line leading-relaxed text-muted-foreground">{item.answer}</p>
                    <div className="flex items-center gap-1 pt-1">
                      <Button type="button" size="sm" variant="ghost" onClick={() => void copyText(item.id, item.answer)} className="h-6 gap-1 px-2 text-xs">
                        {copiedId === item.id ? <Check className="size-3 text-emerald-400" /> : <Copy className="size-3" />}
                        {copiedId === item.id ? 'Copied' : 'Copy'}
                      </Button>
                      <Button type="button" size="sm" variant="ghost" onClick={() => void deleteQa(item.id)} className="h-6 px-2 text-xs text-muted-foreground hover:text-destructive">
                        <Trash2 className="size-3" />
                      </Button>
                    </div>
                  </div>
                ))}
              </section>
            )}

            <section className="grid gap-2">
              <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                <Globe className="size-3.5" />
                General — all companies ({generalQa.length})
              </h3>
              {generalQa.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  No general answers saved yet. Click "Save General" on any chat reply or add one above.
                </p>
              ) : (
                generalQa.map((item) => (
                  <div key={item.id} className="grid gap-1.5 rounded-xl border border-hairline bg-surface/60 p-3 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-semibold text-foreground">{item.question}</p>
                      <Badge variant="secondary" className="shrink-0 text-[10px]">General</Badge>
                    </div>
                    <p className="whitespace-pre-line leading-relaxed text-muted-foreground">{item.answer}</p>
                    <div className="flex items-center gap-1 pt-1">
                      <Button type="button" size="sm" variant="ghost" onClick={() => void copyText(item.id, item.answer)} className="h-6 gap-1 px-2 text-xs">
                        {copiedId === item.id ? <Check className="size-3 text-emerald-400" /> : <Copy className="size-3" />}
                        {copiedId === item.id ? 'Copied' : 'Copy'}
                      </Button>
                      <Button type="button" size="sm" variant="ghost" onClick={() => void deleteQa(item.id)} className="h-6 px-2 text-xs text-muted-foreground hover:text-destructive">
                        <Trash2 className="size-3" />
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </section>
          </div>
        )}
      </SidePanelContent>
    </SidePanel>
  );
}
