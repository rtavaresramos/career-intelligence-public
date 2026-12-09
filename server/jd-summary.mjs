import OpenAI from 'openai';

const DEFAULT_CLOUD_MODEL = 'gpt-4o-mini';
const DEFAULT_LOCAL_MODEL = 'qwen3.5:9b';
const DEFAULT_LOCAL_BASE_URL = 'http://127.0.0.1:11434/v1';

function isLocalBaseUrl(url) {
  try {
    const parsed = new URL(url);
    return parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost' || parsed.hostname === '::1';
  } catch {
    return false;
  }
}

function serviceError(message, status = 400, code = 'JD_SUMMARY_FAILED') {
  const error = new Error(message);
  error.status = status;
  error.code = code;
  return error;
}

function stripThinking(text) {
  return text.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
}

export async function summarizeJobDescription({ repository, id, env = process.env }) {
  const job = repository.getApplication(id);
  if (!job) throw serviceError('Job not found.', 404, 'NOT_FOUND');
  if (!job.jobDescription?.trim()) {
    throw serviceError('This job has no description to summarize.', 400, 'EMPTY_JD');
  }

  const configuredBase = env.OPENAI_BASE_URL?.trim();
  const configuredKey = env.OPENAI_API_KEY?.trim();
  const baseURL = configuredBase || (configuredKey ? 'https://api.openai.com/v1' : DEFAULT_LOCAL_BASE_URL);
  const localProvider = isLocalBaseUrl(baseURL);
  const apiKey = configuredKey || (localProvider ? 'ollama' : '');
  if (!apiKey) {
    throw serviceError('Configure OPENAI_API_KEY or run local Ollama to summarize job descriptions.', 424, 'AI_UNAVAILABLE');
  }

  const model = env.CAREER_RESUME_MODEL?.trim() || (localProvider ? DEFAULT_LOCAL_MODEL : DEFAULT_CLOUD_MODEL);
  const client = new OpenAI({
    apiKey,
    baseURL,
    timeout: localProvider ? 120_000 : 30_000,
    maxRetries: 0,
  });

  const systemPrompt = [
    'You summarize job descriptions for a busy software engineer so they can scan a role in 20 seconds.',
    'Write in clean, plain English (keep original language terms only for specific German/local requirements like "German C1").',
    'Use this exact compact structure with short bullets (no fluff, no filler, no inventing facts not in the JD):',
    '',
    'TL;DR',
    '2–3 crisp sentences covering what the company does and what this role actually owns.',
    '',
    'Core responsibilities',
    '- 3 to 5 concise bullets',
    '',
    'Must-have skills & stack',
    '- 3 to 5 concise bullets',
    '',
    'Logistics & watchouts',
    '- Location / remote or hybrid policy, required languages (e.g. German C1 / English), travel, salary (only if explicitly stated in the JD).',
  ].join('\n');

  const userPrompt = [
    `Role: ${job.role}`,
    `Company: ${job.company}`,
    job.location ? `Location: ${job.location}` : '',
    '',
    'Job Description:',
    job.jobDescription.slice(0, 14_000),
  ].filter(Boolean).join('\n');

  let raw = '';
  try {
    const response = await client.chat.completions.create({
      model,
      temperature: 0.2,
      max_tokens: 900,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
    });
    raw = response.choices?.[0]?.message?.content ?? '';
  } catch (error) {
    const detail = error instanceof Error ? error.message : 'AI provider unavailable';
    throw serviceError(
      localProvider
        ? `Could not reach local Ollama (${model}): ${detail}`
        : `Could not summarize job description: ${detail}`,
      502,
      'AI_PROVIDER_ERROR',
    );
  }

  const jobSummary = stripThinking(raw);
  if (!jobSummary) {
    throw serviceError('The AI returned an empty summary. Try again.', 502, 'EMPTY_SUMMARY');
  }

  const application = repository.updateApplication(id, { jobSummary });
  return { application, jobSummary, model };
}
