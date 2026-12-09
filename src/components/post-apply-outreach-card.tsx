import {
  Badge,
  Button,
  buttonVariants,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Input,
  Textarea,
} from '@personal-platform/ui';
import { Check, CheckCircle2, Copy, ExternalLink, Pencil, Send, UserRound } from 'lucide-react';
import * as React from 'react';
import {
  buildLinkedInRecruiterSearchUrl,
  buildOutreachDraft,
  extractHiringContactFromJd,
  type HiringContact,
} from '../domain/hiring-contact.ts';
import type { Profile } from '../domain/profile.ts';
import { formatDateTime, type JobApplication } from '../domain/types.ts';

export function PostApplyOutreachCard({
  job,
  profile,
  onSaveContact,
}: {
  job: JobApplication;
  profile?: Profile;
  onSaveContact?: (contact: HiringContact) => Promise<void>;
}) {
  const detected = React.useMemo(
    () => job.hiringContact ?? extractHiringContactFromJd(job.jobDescription),
    [job.hiringContact, job.jobDescription],
  );
  const [editingContact, setEditingContact] = React.useState(false);
  const [name, setName] = React.useState(detected?.name ?? '');
  const [role, setRole] = React.useState(detected?.role ?? '');
  const [linkedinUrl, setLinkedinUrl] = React.useState(detected?.linkedinUrl ?? '');
  const [email, setEmail] = React.useState(detected?.email ?? '');
  const [draft, setDraft] = React.useState(
    detected?.outreachDraft || buildOutreachDraft(job, detected, profile),
  );
  const [saving, setSaving] = React.useState(false);
  const [copied, setCopied] = React.useState(false);

  React.useEffect(() => {
    const next = job.hiringContact ?? extractHiringContactFromJd(job.jobDescription);
    setName(next?.name ?? '');
    setRole(next?.role ?? '');
    setLinkedinUrl(next?.linkedinUrl ?? '');
    setEmail(next?.email ?? '');
    setDraft(next?.outreachDraft || buildOutreachDraft(job, next, profile));
    setEditingContact(false);
  }, [job.id, job.hiringContact, job.appliedAt]);

  const isApplied = Boolean(job.appliedAt)
    || job.status === 'Aplicado'
    || job.status === 'Follow-up'
    || job.status === 'Entrevista';
  if (!isApplied) return null;

  const sentAt = job.hiringContact?.sentAt ?? null;
  const searchUrl = buildLinkedInRecruiterSearchUrl(job.company);

  const persist = async (patch?: Partial<HiringContact>) => {
    if (!onSaveContact) return;
    setSaving(true);
    try {
      const next: HiringContact = {
        ...(name.trim() ? { name: name.trim() } : {}),
        ...(role.trim() ? { role: role.trim() } : {}),
        ...(linkedinUrl.trim() ? { linkedinUrl: linkedinUrl.trim() } : {}),
        ...(email.trim() ? { email: email.trim() } : {}),
        outreachDraft: draft.trim(),
        sentAt: patch && 'sentAt' in patch ? patch.sentAt : sentAt,
        ...patch,
      };
      await onSaveContact(next);
      setEditingContact(false);
    } finally {
      setSaving(false);
    }
  };

  const copyMessage = async () => {
    try {
      await navigator.clipboard.writeText(draft);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard restrictions
    }
  };

  return (
    <Card className="border-primary/30 bg-primary/[0.04]">
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-3">
        <div className="flex flex-wrap items-center gap-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <Send className="size-4 text-primary" aria-hidden="true" />
            Hiring Contact &amp; Follow-up Outreach
          </CardTitle>
          {onSaveContact ? (
            <button
              type="button"
              disabled={saving}
              onClick={() => void persist({ sentAt: sentAt ? null : new Date().toISOString() })}
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors ${
                sentAt
                  ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                  : 'border-amber-500/40 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20'
              }`}
              title={sentAt ? 'Click to mark as not sent' : 'Click to mark outreach message as sent'}
            >
              <CheckCircle2 className="size-3.5" aria-hidden="true" />
              {sentAt ? 'Message sent' : 'Not sent yet'}
            </button>
          ) : (
            <Badge variant={sentAt ? 'accent' : 'secondary'}>
              {sentAt ? 'Message sent' : 'Not sent yet'}
            </Badge>
          )}
        </div>
        {onSaveContact && (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => setEditingContact((v) => !v)}
            className="h-7 gap-1 px-2 text-xs"
          >
            <Pencil className="size-3" aria-hidden="true" />
            {editingContact ? 'Close' : name || linkedinUrl ? 'Edit contact' : 'Add contact'}
          </Button>
        )}
      </CardHeader>

      <CardContent className="grid gap-3 text-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-hairline bg-surface/60 px-3 py-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <UserRound className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <div className="min-w-0">
              <p className="truncate font-medium text-foreground">
                {name || `Hiring Team at ${job.company}`}
              </p>
              <p className="truncate text-xs text-muted-foreground">
                {[role, email].filter(Boolean).join(' · ') || 'No direct contact listed — search on LinkedIn below'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {linkedinUrl ? (
              <a
                href={linkedinUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={buttonVariants({ variant: 'glass-accent', size: 'sm' })}
              >
                <ExternalLink className="size-3.5" aria-hidden="true" />
                Open LinkedIn profile
              </a>
            ) : (
              <a
                href={searchUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={buttonVariants({ variant: 'glass', size: 'sm' })}
              >
                <ExternalLink className="size-3.5" aria-hidden="true" />
                Find recruiter on LinkedIn
              </a>
            )}
          </div>
        </div>

        {editingContact && (
          <div className="grid gap-2.5 rounded-xl border border-hairline bg-surface/50 p-3">
            <div className="grid gap-2 sm:grid-cols-2">
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Contact name (e.g. Anna Müller)"
              />
              <Input
                value={role}
                onChange={(e) => setRole(e.target.value)}
                placeholder="Role (e.g. Engineering Manager / Recruiter)"
              />
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <Input
                type="url"
                value={linkedinUrl}
                onChange={(e) => setLinkedinUrl(e.target.value)}
                placeholder="https://www.linkedin.com/in/..."
              />
              <Input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="recruiter@company.com (optional)"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" size="sm" variant="ghost" onClick={() => setEditingContact(false)}>
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                variant="glass-accent"
                disabled={saving}
                onClick={() => {
                  const updatedDraft = buildOutreachDraft(job, { name, role, linkedinUrl, email }, profile);
                  setDraft(updatedDraft);
                  void persist({ outreachDraft: updatedDraft });
                }}
              >
                {saving ? 'Saving…' : 'Save contact & refresh draft'}
              </Button>
            </div>
          </div>
        )}

        <div className="grid gap-2">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor={`outreach-draft-${job.id}`} className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Draft LinkedIn note (
              <span className={draft.length > 200 ? 'text-amber-400' : ''}>
                {draft.length}/200 chars
              </span>
              )
            </label>
            {sentAt && (
              <span className="text-xs text-muted-foreground">
                Sent on {formatDateTime(sentAt)}
              </span>
            )}
          </div>
          <Textarea
            id={`outreach-draft-${job.id}`}
            rows={3}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            className="text-sm leading-relaxed"
          />
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" size="sm" variant="glass-accent" onClick={() => void copyMessage()} className="gap-1.5">
              {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
              {copied ? 'Copied message' : 'Copy message'}
            </Button>
            {onSaveContact && (
              <>
                <Button
                  type="button"
                  size="sm"
                  variant="glass"
                  disabled={saving}
                  onClick={() => void persist()}
                >
                  Save draft
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={saving}
                  onClick={() => void persist({ sentAt: sentAt ? null : new Date().toISOString() })}
                  className="gap-1.5 text-xs"
                >
                  <CheckCircle2 className="size-3.5" aria-hidden="true" />
                  {sentAt ? 'Unmark sent' : 'Mark outreach sent'}
                </Button>
              </>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
