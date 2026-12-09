function parsePlaybook(raw) {
  if (!raw || typeof raw !== 'string') return null;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function hydrateApplication(row, events) {
  return {
    id: row.id,
    company: row.company,
    role: row.role,
    jobDescription: row.job_description,
    status: row.status,
    location: row.location ?? undefined,
    sourceUrl: row.source_url ?? undefined,
    excitementRating: row.excitement_rating === 1 || row.excitement_rating === 2 || row.excitement_rating === 3
      ? row.excitement_rating
      : null,
    hrScreenPlaybook: parsePlaybook(row.hr_screen_playbook),
    preparedDraft: parsePlaybook(row.prepared_draft),
    jobSummary: typeof row.job_summary === 'string' && row.job_summary.trim() ? row.job_summary : null,
    hiringContact: parsePlaybook(row.hiring_contact),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    discoveredAt: row.discovered_at ?? null,
    downloadedAt: row.downloaded_at ?? null,
    appliedAt: row.applied_at ?? null,
    statusEvents: events.map((event) => ({
      id: event.id,
      applicationId: event.application_id,
      fromStatus: event.from_status ?? null,
      toStatus: event.to_status,
      occurredAt: event.occurred_at,
      note: event.note ?? null,
    })),
  };
}
