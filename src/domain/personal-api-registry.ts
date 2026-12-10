export interface PersonalApiClient {
  importJobUrl(url: string): Promise<{ ok: boolean; status: number; data: Record<string, unknown> }>;
  fetchPreferenceFit(jobId: string): Promise<Response>;
  fetchAssistant(jobId: string): Promise<Response>;
  sendAssistantMessage(
    jobId: string,
    payload: { message: string; imageDataUrl?: string | null; style?: 'shorter' | 'human' | null },
  ): Promise<Response>;
  clearAssistantHistory(jobId: string): Promise<Response>;
  saveQaBankEntry(payload: {
    question: string;
    answer: string;
    scope: 'general' | 'company_attached';
    applicationId?: string | null;
    company?: string | null;
  }): Promise<Response>;
  deleteQaBankEntry(id: string): Promise<Response>;
  askBoardAssistant(payload: {
    message: string;
    history?: Array<{ role: 'user' | 'assistant'; content: string }>;
  }): Promise<Response>;
  appendAiTransitionMilestones(): Promise<Response>;
  fetchTtsAudio(payload: { text: string; language: string }, signal?: AbortSignal): Promise<Response>;
}

let activeClient: PersonalApiClient | null = null;

export function registerPersonalApi(client: PersonalApiClient | null): void {
  activeClient = client;
}

export function getPersonalApi(): PersonalApiClient | null {
  return activeClient;
}
