import { JOB_STATUSES } from '../src/domain/types.ts';

const IN_PROGRESS = new Set(['Aguardando confirmação', 'Aplicado', 'Follow-up', 'Entrevista', 'Oferta']);

export async function buildOverview(repository) {
  const applications = await repository.listApplications();
  const stageCounts = Object.fromEntries(JOB_STATUSES.map((status) => [status, applications.filter((item) => item.status === status).length]));
  const E1 = [...IN_PROGRESS].reduce((total, status) => total + (stageCounts[status] ?? 0), 0);
  const E2 = stageCounts['Para avaliar'] ?? 0;
  const E3 = stageCounts['Aguardando confirmação'] ?? 0;
  const E4 = (stageCounts['Entrevista'] ?? 0) + (stageCounts['Oferta'] ?? 0);
  const E5 = JOB_STATUSES.map((status) => stageCounts[status] ?? 0);

  let profileState = null;
  let profileError = null;
  try {
    profileState = repository.profiles?.read ? await repository.profiles.read() : null;
  } catch (error) {
    profileError = error?.message ?? 'PROFILE_READ_FAILED';
  }
  const E6 = profileState ? (Array.isArray(profileState.documents) ? profileState.documents.length : 0) : null;
  const E7 = profileState ? (Array.isArray(profileState.evidence) ? profileState.evidence.length : 0) : null;

  let E8 = null;
  let analysisError = null;
  try {
    if (repository.evaluations?.countAll) E8 = await repository.evaluations.countAll();
  } catch (error) {
    analysisError = error?.message ?? 'ANALYSIS_COUNT_FAILED';
    E8 = null;
  }

  let preferenceSignals = [];
  let preferenceError = null;
  try {
    preferenceSignals = await repository.listPreferenceSignals();
  } catch (error) {
    preferenceError = error?.message ?? 'PREFERENCE_SIGNALS_FAILED';
  }

  let discoveryAttempts = [];
  try {
    if (typeof repository.listDiscoveryAttempts === 'function') discoveryAttempts = await repository.listDiscoveryAttempts();
  } catch {
    discoveryAttempts = [];
  }

  const overview = {
    E1, E2, E3, E4, E5,
    E6, E7, E8,
    stages: stageCounts,
    stageCounts,
    statusCounts: stageCounts,
    preferenceSignals: preferenceSignals.length,
    V3: preferenceSignals.length,
    V4: discoveryAttempts.length,
    discoveryAttempts: discoveryAttempts.length,
    applicationsCount: applications.length,
    applications,
    partial: Boolean(profileError || analysisError || preferenceError),
    errors: [profileError, analysisError, preferenceError].filter(Boolean),
    generatedAt: new Date().toISOString(),
  };
  return overview;
}