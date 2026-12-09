import {
  Banner,
  Button,
  CustomSelect,
  FormErrorMessage,
  FormField,
  FormHelperText,
  FormLabel,
  Input,
  MultiStepModal,
  Textarea,
} from '@personal-platform/ui';
import { ArrowRight, Link2 } from 'lucide-react';
import * as React from 'react';
import { isPreparationStatus } from '../domain/application-preparation.ts';
import { findDuplicateJob } from '../domain/duplicate-job.ts';
import { getPersonalApi } from '../domain/personal-api-registry.ts';
import { AiCookingStatus, ensureMinDuration } from './ai-cooking-status.tsx';
import type { HiringContact } from '../domain/hiring-contact.ts';
import {
  JOB_STATUSES,
  validateCreateJobInput,
  type CreateJobInput,
  type JobApplication,
  type JobStatus,
} from '../domain/types.ts';
import { statusLabel } from './status-meta.ts';

export interface JobModalProps {
  open: boolean;
  mode: 'create' | 'edit' | 'capture';
  initialStatus?: JobStatus;
  editingJob?: JobApplication | null;
  existingJobs?: ReadonlyArray<JobApplication>;
  returnFocusTo?: HTMLElement | null;
  onOpenChange: (open: boolean) => void;
  onSubmit: (payload: CreateJobInput) => Promise<void>;
}

const STATUS_OPTIONS = JOB_STATUSES.filter(status => !isPreparationStatus(status)).map((status) => ({
  value: status,
  label: statusLabel(status),
}));

export function JobModal({
  open,
  mode,
  initialStatus = 'Para avaliar',
  editingJob,
  existingJobs = [],
  returnFocusTo,
  onOpenChange,
  onSubmit,
}: JobModalProps) {
  const capture = mode === 'capture';
  const isEdit = mode === 'edit';
  const [wizardStep, setWizardStep] = React.useState<1 | 2>(isEdit ? 2 : 1);
  const [company, setCompany] = React.useState('');
  const [role, setRole] = React.useState('');
  const [status, setStatus] = React.useState<JobStatus>(initialStatus);
  const [location, setLocation] = React.useState('');
  const [sourceUrl, setSourceUrl] = React.useState('');
  const [jobDescription, setJobDescription] = React.useState('');
  const [hiringContact, setHiringContact] = React.useState<HiringContact | null>(null);
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string>>({});
  const [submitError, setSubmitError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);
  const [importing, setImporting] = React.useState(false);
  const [importNotice, setImportNotice] = React.useState<string | null>(null);

  const hydratedKeyRef = React.useRef<string>('');

  React.useEffect(() => {
    if (!open) {
      hydratedKeyRef.current = '';
      return;
    }
    const nextKey =
      isEdit && editingJob
        ? `edit:${editingJob.id}:${editingJob.updatedAt}`
        : `${mode}:${initialStatus}`;

    if (hydratedKeyRef.current === nextKey) return;
    hydratedKeyRef.current = nextKey;

    if (isEdit && editingJob) {
      setWizardStep(2);
      setCompany(editingJob.company);
      setRole(editingJob.role);
      setStatus(editingJob.status);
      setLocation(editingJob.location ?? '');
      setSourceUrl(editingJob.sourceUrl ?? '');
      setJobDescription(editingJob.jobDescription);
      setHiringContact(editingJob.hiringContact ?? null);
    } else {
      setWizardStep(1);
      setCompany('');
      setRole('');
      setStatus(initialStatus);
      setLocation('');
      setSourceUrl('');
      setJobDescription('');
      setHiringContact(null);
    }
    setFieldErrors({});
    setSubmitError(null);
    setImportNotice(null);
    setImporting(false);
  }, [open, mode, isEdit, editingJob, initialStatus]);

  const handleImportStep = async () => {
    const trimmed = sourceUrl.trim();
    if (!trimmed) {
      setFieldErrors({ sourceUrl: 'Paste a job URL or choose "Enter manually".' });
      return;
    }
    if (importing || submitting) return;

    const urlDup = findDuplicateJob({ sourceUrl: trimmed }, existingJobs);
    if (urlDup) {
      setSubmitError(`This job is already on your board (${urlDup.role} at ${urlDup.company}).`);
      return;
    }

    setImporting(true);
    setFieldErrors({});
    setSubmitError(null);
    setImportNotice(null);
    const startedAt = Date.now();
    try {
      const api = getPersonalApi();
      if (!api) {
        throw new Error('Automatic URL import requires local workspace mode. You can continue manually.');
      }
      const { ok, data: payload } = await api.importJobUrl(trimmed);
      await ensureMinDuration(startedAt, 950);
      if (!ok || !payload?.extracted) {
        throw new Error((typeof payload?.error === 'string' && payload.error) || 'Could not import this URL automatically. You can continue manually.');
      }
      const { extracted, method } = payload as {
        extracted: { company?: string; role?: string; location?: string; jobDescription?: string; sourceUrl?: string; hiringContact?: HiringContact | null };
        method?: string;
      };

      const extractedDup = findDuplicateJob(
        { sourceUrl: extracted.sourceUrl ?? trimmed, company: extracted.company, role: extracted.role },
        existingJobs,
      );
      if (extractedDup) {
        setSubmitError(`This job is already on your board (${extractedDup.role} at ${extractedDup.company}).`);
        return;
      }

      if (extracted.company) setCompany(extracted.company);
      if (extracted.role) setRole(extracted.role);
      if (extracted.location) setLocation(extracted.location);
      if (extracted.jobDescription) setJobDescription(extracted.jobDescription);
      if (extracted.sourceUrl) setSourceUrl(extracted.sourceUrl);
      if (extracted.hiringContact) setHiringContact(extracted.hiringContact);
      const methodLabel =
        method === 'linkedin-guest'
          ? 'LinkedIn posting'
          : method === 'json-ld'
            ? 'structured job data'
            : method === 'local-ai'
              ? 'local AI'
              : 'page metadata';
      setImportNotice(`Filled from ${methodLabel}. Review the fields below and click Save.`);
      setWizardStep(2);
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : 'Could not import this URL.');
    } finally {
      setImporting(false);
    }
  };

  const handleFormSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (wizardStep === 1 && !isEdit) {
      await handleImportStep();
      return;
    }
    if (submitting || importing) return;

    const draft: CreateJobInput = {
      company,
      role,
      jobDescription,
      status,
      assistedCapture: capture || undefined,
      location: location.trim() || undefined,
      sourceUrl: sourceUrl.trim() || undefined,
      ...(hiringContact ? { hiringContact } : {}),
    };

    const validation = validateCreateJobInput(draft, isEdit);
    if (!validation.valid) {
      setFieldErrors(validation.errors);
      setSubmitError('Check the highlighted fields. Your entries are still in the form.');
      const field = Object.keys(validation.errors)[0];
      const fieldIds: Record<string, string> = { sourceUrl: 'job-source-url', jobDescription: 'job-description' };
      event.currentTarget.querySelector<HTMLElement>(`#${fieldIds[field] ?? `job-${field}`}`)?.focus();
      return;
    }

    const dup = findDuplicateJob(draft, existingJobs, isEdit ? editingJob?.id : undefined);
    if (dup) {
      setSubmitError(`This job is already on your board (${dup.role} at ${dup.company}).`);
      return;
    }

    setFieldErrors({});
    setSubmitError(null);
    setSubmitting(true);

    try {
      await onSubmit(draft);
      onOpenChange(false);
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : capture
            ? 'Could not save the job. The link and description are still in the form.'
            : 'Could not save the job. Your entries are still in the form. Try again.';
      setSubmitError(message);
    } finally {
      setSubmitting(false);
    }
  };

  const isStepOne = !isEdit && wizardStep === 1;
  const title = isEdit
    ? 'Edit job'
    : isStepOne
      ? 'Add a job from link'
      : 'Review & save job';
  const description = isEdit
    ? 'Update the company, role, location, or job description.'
    : isStepOne
      ? 'Paste a LinkedIn or career-page link to auto-fill the posting and check for duplicates.'
      : 'Verify the extracted details before adding this job to your board.';

  return (
    <MultiStepModal
      open={open}
      onOpenChange={(next) => { if (!submitting && !importing) onOpenChange(next); }}
      title={title}
      description={description}
      step={isEdit ? 1 : wizardStep}
      totalSteps={isEdit ? 1 : 2}
      stepKey={isEdit ? 'edit' : `step-${wizardStep}`}
      onBack={!isEdit && wizardStep === 2 ? () => { setSubmitError(null); setWizardStep(1); } : undefined}
      primaryLabel={
        isStepOne
          ? (importing ? 'Fetching job…' : 'Fetch & continue')
          : isEdit
            ? (submitting ? 'Saving…' : 'Save changes')
            : (submitting ? 'Saving…' : 'Save job')
      }
      primaryType="submit"
      primaryDisabled={submitting || importing || (isStepOne && !sourceUrl.trim())}
      busy={submitting || importing}
      error={submitError ?? undefined}
      onFormSubmit={handleFormSubmit}
      className="max-w-2xl"
      onCloseAutoFocus={(event) => {
        if (returnFocusTo?.isConnected) {
          event.preventDefault();
          returnFocusTo.focus();
        }
      }}
    >
      {isStepOne ? (
        <div className="flex flex-col gap-4 py-1">
          <FormField id="job-source-url" hasError={Boolean(fieldErrors.sourceUrl)}>
            <FormLabel requiredIndicator>Job link</FormLabel>
            <div className="relative">
              <Input
                id="job-source-url"
                type="url"
                value={sourceUrl}
                onChange={(event) => {
                  setSourceUrl(event.target.value);
                  if (submitError) setSubmitError(null);
                  if (fieldErrors.sourceUrl) setFieldErrors({});
                }}
                placeholder="https://www.linkedin.com/jobs/view/..."
                error={Boolean(fieldErrors.sourceUrl)}
                disabled={importing}
                autoFocus
              />
            </div>
            <FormHelperText>
              Works with LinkedIn, Greenhouse, Lever, Ashby, Personio, and company career pages (deterministic parser + local AI fallback).
            </FormHelperText>
            {fieldErrors.sourceUrl && (
              <FormErrorMessage>{fieldErrors.sourceUrl}</FormErrorMessage>
            )}
          </FormField>
          {importing && (
            <AiCookingStatus
              steps={[
                'Connecting to job listing…',
                'Extracting role, tech stack & hiring contact…',
                'Structuring job details for review…',
              ]}
              stepIntervalMs={320}
            />
          )}

          <div className="flex items-center justify-between gap-3 rounded-xl border border-hairline bg-surface-elevated/40 px-3.5 py-2.5 text-xs text-muted-foreground">
            <span className="flex items-center gap-2">
              <Link2 className="size-3.5 shrink-0" aria-hidden="true" />
              {sourceUrl.trim() ? 'Site blocked or prefer editing directly?' : 'No link handy?'}
            </span>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={importing}
              onClick={() => {
                setSubmitError(null);
                setFieldErrors({});
                setWizardStep(2);
              }}
              className="h-7 gap-1 px-2 text-xs"
            >
              <span>Enter manually</span>
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {importNotice && (
            <Banner variant="info" dismissible={false}>
              {importNotice}
            </Banner>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField id="job-company" hasError={Boolean(fieldErrors.company)}>
              <FormLabel requiredIndicator>Company</FormLabel>
              <Input
                id="job-company"
                value={company}
                onChange={(event) => setCompany(event.target.value)}
                placeholder="e.g. Nordic Cloud Labs"
                error={Boolean(fieldErrors.company)}
                disabled={submitting}
                autoComplete="organization"
              />
              {fieldErrors.company && (
                <FormErrorMessage>{fieldErrors.company}</FormErrorMessage>
              )}
            </FormField>

            <FormField id="job-role" hasError={Boolean(fieldErrors.role)}>
              <FormLabel requiredIndicator>Role</FormLabel>
              <Input
                id="job-role"
                value={role}
                onChange={(event) => setRole(event.target.value)}
                placeholder="e.g. Staff Frontend Engineer"
                error={Boolean(fieldErrors.role)}
                disabled={submitting}
              />
              {fieldErrors.role && <FormErrorMessage>{fieldErrors.role}</FormErrorMessage>}
            </FormField>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {mode === 'create' && (
              <FormField id="job-status" hasError={Boolean(fieldErrors.status)}>
                <FormLabel>Starting stage</FormLabel>
                <CustomSelect
                  id="job-status"
                  aria-label="Starting stage for job"
                  value={status}
                  onValueChange={(value) => setStatus(value as JobStatus)}
                  options={STATUS_OPTIONS}
                  disabled={submitting}
                />
                {fieldErrors.status && (
                  <FormErrorMessage>{fieldErrors.status}</FormErrorMessage>
                )}
              </FormField>
            )}

            <FormField id="job-location" hasError={Boolean(fieldErrors.location)}>
              <FormLabel>Location or work arrangement</FormLabel>
              <Input
                id="job-location"
                value={location}
                onChange={(event) => setLocation(event.target.value)}
                placeholder="e.g. Berlin (Hybrid)"
                error={Boolean(fieldErrors.location)}
                disabled={submitting}
              />
              {fieldErrors.location && (
                <FormErrorMessage>{fieldErrors.location}</FormErrorMessage>
              )}
            </FormField>
          </div>

          <FormField id="job-source-url" hasError={Boolean(fieldErrors.sourceUrl)}>
            <FormLabel requiredIndicator={capture}>{capture ? 'Job link' : 'Job link (optional)'}</FormLabel>
            <Input
              id="job-source-url"
              type="url"
              required={capture}
              value={sourceUrl}
              onChange={(event) => setSourceUrl(event.target.value)}
              placeholder="https://www.linkedin.com/jobs/view/..."
              error={Boolean(fieldErrors.sourceUrl)}
              disabled={submitting}
            />
            {fieldErrors.sourceUrl && (
              <FormErrorMessage>{fieldErrors.sourceUrl}</FormErrorMessage>
            )}
          </FormField>
          {importing && (
            <AiCookingStatus
              steps={[
                'Connecting to job listing…',
                'Extracting role, tech stack & hiring contact…',
                'Structuring job details for review…',
              ]}
              stepIntervalMs={320}
            />
          )}

          <FormField id="job-description" hasError={Boolean(fieldErrors.jobDescription)}>
            <FormLabel requiredIndicator>Job description</FormLabel>
            <Textarea
              id="job-description"
              rows={7}
              value={jobDescription}
              onChange={(event) => setJobDescription(event.target.value)}
              placeholder="Paste the job description here (requirements, stack, responsibilities...)"
              error={Boolean(fieldErrors.jobDescription)}
              disabled={submitting}
            />
            {fieldErrors.jobDescription ? (
              <FormErrorMessage>{fieldErrors.jobDescription}</FormErrorMessage>
            ) : (
              <FormHelperText>Used for resume matching, HR Screen Playbook, and AI tailoring.</FormHelperText>
            )}
          </FormField>
        </div>
      )}
    </MultiStepModal>
  );
}
