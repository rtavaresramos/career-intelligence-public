import type { PersonalApiClient } from '../domain/personal-api-registry.ts';

export const personalApiClient: PersonalApiClient = {
  async importJobUrl(url: string) {
    const response = await fetch('/api/applications/import-url', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ url }),
    });
    const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    return { ok: response.ok, status: response.status, data };
  },

  fetchPreferenceFit(jobId: string) {
    return fetch(`/api/applications/${encodeURIComponent(jobId)}/preference-fit`, {
      credentials: 'same-origin',
    });
  },

  fetchAssistant(jobId: string) {
    return fetch(`/api/applications/${encodeURIComponent(jobId)}/assistant`, {
      credentials: 'same-origin',
    });
  },

  sendAssistantMessage(jobId, payload) {
    return fetch(`/api/applications/${encodeURIComponent(jobId)}/assistant`, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
    });
  },

  clearAssistantHistory(jobId: string) {
    return fetch(`/api/applications/${encodeURIComponent(jobId)}/assistant`, {
      method: 'DELETE',
      credentials: 'same-origin',
    });
  },

  saveQaBankEntry(payload) {
    return fetch('/api/qa-bank', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
    });
  },

  deleteQaBankEntry(id: string) {
    return fetch(`/api/qa-bank/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      credentials: 'same-origin',
    });
  },

  askBoardAssistant(payload) {
    return fetch('/api/assistant/board', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
    });
  },

  appendAiTransitionMilestones() {
    return fetch('/api/roadmap', {
      method: 'PUT',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ operation: 'append-ai-transition-milestones' }),
    });
  },

  fetchTtsAudio(payload, signal) {
    return fetch('/api/tts', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
      signal,
    });
  },
};
