import {
  Button,
  Checkbox,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@personal-platform/ui';
import * as React from 'react';
import {
  assistanceOptions, buildAssistanceRevision, downloadApprovedRevision, prepareAssistanceRequest, runLocalAssistance, saveApprovedRevision,
  type AssistanceRequest, type AssistanceRevision,
} from '../domain/local-assistance.ts';
import type { DocumentKind, DocumentVersion, ProfileRepository, ProfileState } from '../domain/profile.ts';
import type { JobApplication } from '../domain/types.ts';
import { startPreparedDownload } from '../domain/prepared-downloads.ts';

export interface LocalAssistanceProps {
  job: JobApplication;
  profile: ProfileRepository;
  onDownload: () => Promise<void>;
}

const titles = { cv: 'Resume', letter: 'Cover letter' };
const EMPTY_ANCHOR = '__empty__';
const fallback = 'The simulation did not produce a usable proposal. Use the deterministic preparation available for this job.';

function activeBase(state: ProfileState | null, kind: DocumentKind): DocumentVersion | undefined {
  if (state?.cleanupPending) return undefined;
  return state?.documents.find(version => version.kind === kind && version.id === state.activeDocuments[kind]);
}

export function LocalAssistance({ job, profile, onDownload }: LocalAssistanceProps) {
  const [state, setState] = React.useState<ProfileState | null>(null);
  const [kind, setKind] = React.useState<DocumentKind>('cv');
  const [selected, setSelected] = React.useState('');
  const [verified, setVerified] = React.useState<string[]>([]);
  const [request, setRequest] = React.useState<AssistanceRequest | null>(null);
  const [result, setResult] = React.useState<Awaited<ReturnType<typeof runLocalAssistance>>>(null);
  const [revision, setRevision] = React.useState<AssistanceRevision | null>(null);
  const [approved, setApproved] = React.useState<AssistanceRevision | null>(null);
  const [synthetic, setSynthetic] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [notice, setNotice] = React.useState('');
  const running = React.useRef(false);
  const revisionHeading = React.useRef<HTMLHeadingElement>(null);
  const reviewHeading = React.useRef<HTMLHeadingElement>(null);
  const titleId = React.useId();
  const base = activeBase(state, kind);
  const anchors = base ? assistanceOptions(base, state?.evidence ?? []) : [];

  React.useEffect(() => { if (request && !result) reviewHeading.current?.focus(); }, [request, result]);
  React.useEffect(() => { if (result) revisionHeading.current?.focus(); }, [result]);

  async function perform(action: () => Promise<void>, failure = fallback) {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    try {
      await action();
    } catch {
      setNotice(failure);
    } finally {
      running.current = false;
      setBusy(false);
    }
  }

  function withdraw() {
    setRequest(null);
    setResult(null);
    setRevision(null);
    setApproved(null);
    setSynthetic(false);
    setNotice('');
  }

  function reviewRecut() {
    if (!base) return;
    withdraw();
    const recut = prepareAssistanceRequest(base, state?.evidence ?? [], job.jobDescription, selected, verified);
    if (recut) setRequest(recut);
    else setNotice(fallback);
  }

  async function approve() {
    if (!revision || !request || !base) return;
    const fresh = await profile.read();
    const current = activeBase(fresh, revision.kind);
    const refreshedRequest = current && prepareAssistanceRequest(current, fresh.evidence, job.jobDescription, selected, verified);
    if (!current || current.id !== revision.baseId || current.text !== base.text
        || !refreshedRequest || JSON.stringify({ ...refreshedRequest, scope: request.scope }) !== JSON.stringify(request)) {
      withdraw();
      setState(fresh);
      setNotice('The base document or evidence changed. Review a new excerpt.');
      return;
    }
    const saved = await saveApprovedRevision(revision, revision, async approvedRevision => {
      await profile.change({ type: 'document', kind: approvedRevision.kind, title: `${titles[approvedRevision.kind]} · Variante local para vaga`, text: approvedRevision.text });
    });
    if (!saved) return;
    setApproved(revision);
    setNotice('Variante aprovada e gravada em Documentos.');
  }

  return (
    <section aria-labelledby={titleId} className="grid gap-3 rounded-lg border border-hairline p-4">
      <h3 id={titleId} className="font-semibold">Adaptation and gaps · Local simulation</h3>
      <p className="text-sm">Use synthetic data. Choose the excerpt and confirm work examples before running the simulation.</p>
      {notice && <p role="status">{notice}</p>}
      {!state ? (
        <div><Button type="button" variant="glass" disabled={busy} onClick={() => void perform(async () => {
          setState(await profile.read());
          setNotice('');
        })}>Selecionar trecho</Button></div>
      ) : (
        <>
          <fieldset className="grid gap-3 min-w-0" disabled={busy}>
            <div className="grid gap-1">
              <label htmlFor={`${titleId}-kind`}>Documento-base</label>
              <Select
                value={kind}
                disabled={busy}
                onValueChange={value => {
                  setKind(value as DocumentKind);
                  setSelected('');
                  setVerified([]);
                  withdraw();
                }}
              >
                <SelectTrigger id={`${titleId}-kind`}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="cv">Resume</SelectItem>
                  <SelectItem value="letter">Cover letter</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {!anchors.some(anchor => anchor.source === 'base') ? (
              <p>Choose a text base version with a usable excerpt in Documents. Use deterministic preparation for PDFs.</p>
            ) : (
              <>
                <div className="grid gap-1">
                  <label htmlFor={`${titleId}-anchor`}>Trecho para adaptar</label>
                  <Select
                    value={selected || EMPTY_ANCHOR}
                    disabled={busy}
                    onValueChange={value => {
                      setSelected(value === EMPTY_ANCHOR ? '' : value);
                      withdraw();
                    }}
                  >
                    <SelectTrigger id={`${titleId}-anchor`}>
                      <SelectValue placeholder="Choose an excerpt" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={EMPTY_ANCHOR}>Choose an excerpt</SelectItem>
                      {anchors.filter(anchor => anchor.source === 'base').map(anchor => (
                        <SelectItem key={anchor.id} value={anchor.id}>{anchor.text}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                {anchors.filter(anchor => anchor.source === 'evidence').length > 0 && (
                  <fieldset className="grid gap-2">
                    <legend>Verified examples to include, up to four</legend>
                    {anchors.filter(anchor => anchor.source === 'evidence').map(anchor => {
                      const evidenceId = `${titleId}-evidence-${anchor.id}`;
                      const isChecked = verified.includes(anchor.id);
                      return (
                        <div className="flex items-start gap-2 break-words" key={anchor.id}>
                          <Checkbox
                            id={evidenceId}
                            className="mt-1"
                            checked={isChecked}
                            disabled={busy || (verified.length >= 4 && !isChecked)}
                            onCheckedChange={value => {
                              const checked = value === true;
                              setVerified(previous => checked ? [...previous, anchor.id] : previous.filter(id => id !== anchor.id));
                              withdraw();
                            }}
                          />
                          <label htmlFor={evidenceId} className="cursor-pointer">{anchor.text}</label>
                        </div>
                      );
                    })}
                  </fieldset>
                )}
                <div><Button type="button" variant="glass" disabled={!selected} onClick={reviewRecut}>Revisar recorte</Button></div>
              </>
            )}
          </fieldset>
          {request && !result && (
            <div className="grid gap-2 min-w-0">
              <h4 tabIndex={-1} ref={reviewHeading}>Excerpt for simulation</h4>
              <p>Trecho do documento-base: <q className="break-words">{request.base.text}</q></p>
              {request.evidence.map(item => <p key={item.id}>Exemplo verificado: <q className="break-words">{item.text}</q></p>)}
              {request.requirements.map(item => <p key={item.id}>Job description excerpt: <q className="break-words">{item.quote}</q></p>)}
              <div className="flex items-start gap-2">
                <Checkbox
                  id={`${titleId}-synthetic`}
                  className="mt-1"
                  checked={synthetic}
                  disabled={busy}
                  onCheckedChange={value => setSynthetic(value === true)}
                />
                <label htmlFor={`${titleId}-synthetic`} className="cursor-pointer">
                  I confirm this excerpt contains only synthetic data.
                </label>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="glass-accent" disabled={busy || !synthetic} onClick={() => void perform(async () => {
                  if (!synthetic) return;
                  const proposal = await runLocalAssistance(true, request);
                  if (!proposal) {
                    withdraw();
                    setNotice(fallback);
                    return;
                  }
                  setResult(proposal);
                  setRevision(base ? buildAssistanceRevision(base, request, proposal.addition) : null);
                })}>Autorizar e simular</Button>
                <Button type="button" variant="ghost" disabled={busy} onClick={withdraw}>Cancel excerpt</Button>
              </div>
            </div>
          )}
          {result && (
            <div className="grid gap-3 min-w-0">
              <h4 tabIndex={-1} ref={revisionHeading}>Requisitos, lacunas e proposta</h4>
              {result.rows.length ? (
                <ul className="grid list-disc gap-2 pl-5">
                  {result.rows.map(row => (
                    <li key={row.id} className="break-words">
                      {row.requirement.canonical_term} ({row.requirement.jdPriority === 'must_have' ? 'required' : 'nice to have'}). Job description: <q>{row.quote}</q>.
                      {row.anchor ? <> {row.anchor.source === 'base' ? 'Base document excerpt' : 'Verified example'}: <q>{row.anchor.text}</q>.</> : ' Gap: do you have a real example proving this requirement?'}
                    </li>
                  ))}
                </ul>
              ) : <p>No requirement was recognized in the excerpt. Provide a more specific description.</p>}
              {revision ? (
                <div className="grid gap-2">
                  <h5>Comparar trecho</h5>
                  <p className="whitespace-pre-wrap break-words">Original: {revision.before}</p>
                  <p className="whitespace-pre-wrap break-words">Proposta: {revision.after}</p>
                  <div className="flex flex-wrap gap-2">
                    {!approved && <Button type="button" variant="glass-accent" disabled={busy} onClick={() => void perform(approve, 'Could not save the variant. Try again.')}>Approve review and save variant</Button>}
                    {approved === revision && (['pdf', 'md'] as const).map(format => (
                      <Button variant="glass" type="button" key={format} disabled={busy} onClick={() => void perform(async () => {
                        const report = await downloadApprovedRevision(revision, approved, job, accepted =>
                          startPreparedDownload({ kind: accepted.kind, title: titles[accepted.kind], parts: [
                            { text: accepted.text, origin: 'Approved review', referenceId: accepted.baseId },
                          ] }, format));
                        if (!report) {
                          setNotice('The deterministic analysis does not yet allow downloading the variant. Use deterministic preparation.');
                          return;
                        }
                        await onDownload();
                        setNotice(`Download started. Deterministic analysis: ${report.score.overall} of 100.`);
                      })}>Baixar variante em {format === 'md' ? 'Markdown' : 'PDF'}</Button>
                    ))}
                    <Button type="button" variant="ghost" disabled={busy} onClick={withdraw}>{approved ? 'Back' : 'Reject and go back'}</Button>
                  </div>
                </div>
              ) : <p>The simulation did not find a verified addition for this excerpt.</p>}
            </div>
          )}
        </>
      )}
    </section>
  );
}
