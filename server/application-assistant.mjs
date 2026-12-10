import OpenAI from 'openai';
import { findRepeatCompanyApplications } from '../src/domain/application-quality-checks.ts';
import { availableDocumentVersions } from '../src/domain/grader/document-versions.ts';
import { rankEvidenceForJob } from '../src/domain/hr-screen-playbook.ts';
import { extractTextFromImageDataUrl, parseImageDataUrl } from './local-ocr.mjs';

const DEFAULT_LOCAL_BASE_URL = 'http://127.0.0.1:11434/v1';
const DEFAULT_LOCAL_ASSISTANT_MODEL = 'gemma4:e2b';
const FALLBACK_LOCAL_MODELS = ['ministral-3:8b', 'qwen3.5:9b'];
const DEFAULT_CLOUD_MODEL = 'gpt-4o-mini';

function isLocalBaseUrl(url) {
  try {
    const parsed = new URL(url);
    return parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost' || parsed.hostname === '::1';
  } catch {
    return false;
  }
}

function serviceError(message, status = 400, code = 'ASSISTANT_ERROR') {
  const error = new Error(message);
  error.status = status;
  error.code = code;
  return error;
}

function stripThinking(text) {
  return String(text ?? '').replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
}

export async function askApplicationAssistant({
  repository,
  applicationId,
  message = '',
  imageDataUrl = null,
  style = null,
  env = process.env,
  ocrFn = extractTextFromImageDataUrl,
  chatFn = null,
}) {
  const job = repository.getApplication(applicationId);
  if (!job) throw serviceError('Job not found.', 404, 'NOT_FOUND');

  const configuredBase = env.OPENAI_BASE_URL?.trim();
  const configuredKey = env.OPENAI_API_KEY?.trim();
  const baseURL = configuredBase || (configuredKey ? 'https://api.openai.com/v1' : DEFAULT_LOCAL_BASE_URL);
  const localProvider = isLocalBaseUrl(baseURL);
  const parsedImage = imageDataUrl ? parseImageDataUrl(imageDataUrl) : null;
  if (imageDataUrl && !parsedImage && ocrFn === extractTextFromImageDataUrl) {
    throw serviceError('Unsupported image format. Paste a PNG, JPEG, or WebP screenshot (up to 8 MB).', 400, 'INVALID_IMAGE');
  }
  const useNativeLocalVision = Boolean(imageDataUrl && parsedImage && localProvider && !chatFn && ocrFn === extractTextFromImageDataUrl);

  let extractedText = null;
  if (imageDataUrl && !useNativeLocalVision) {
    extractedText = await ocrFn(imageDataUrl);
  }

  const trimmedMessage = String(message ?? '').trim();
  if (!trimmedMessage && !extractedText && !useNativeLocalVision) {
    throw serviceError('Type a question or paste a screenshot of the application form.', 400, 'EMPTY_PROMPT');
  }

  const profileState = repository.profiles.read();
  const profile = profileState.profile;
  const versions = availableDocumentVersions(profileState);
  const activeCv = versions.find((v) => v.kind === 'cv' && v.id === profileState.activeDocuments.cv);

  const hybridRag = repository.embeddings
    ? await repository.embeddings.rankHybrid(job, profileState.evidence, { limit: 4, env })
    : { items: rankEvidenceForJob(job, profileState.evidence, 4) };

  const qaBank = repository.listQaBank({ applicationId: job.id, company: job.company });
  const priorMessages = repository.listJobChat(job.id).slice(-6);
  const allApplications = repository.listApplications?.('') ?? [];
  const repeatHistory = findRepeatCompanyApplications(
    job,
    allApplications,
    profileState.historicalCompanies ?? [],
  );

  const salaryPref = profile.salaryPreference;
  const salaryLine = salaryPref?.minimum
    ? `${salaryPref.minimum}${salaryPref.maximum ? `–${salaryPref.maximum}` : ''} ${salaryPref.currency ?? 'EUR'}/${salaryPref.period ?? 'year'} (Germany anchor rule: quote +10% when asked for expectations)`
    : profile.salaryRange || 'Not specified';

  const contextBlocks = [
    `TARGET JOB:\nRole: ${job.role}\nCompany: ${job.company}\nLocation: ${job.location ?? 'Unspecified'}\nSummary/JD:\n${(job.jobSummary || job.jobDescription).slice(0, 1_400)}`,
    `CANDIDATE PROFILE:\nTarget roles: ${(profile.targetRoles ?? [profile.targetRole]).filter(Boolean).join(', ')}\nSalary target: ${salaryLine}\nNotice period: ${profile.noticePeriod || 'Check CV'}\nSkills: ${(profile.skills || '').slice(0, 450)}`,
    activeCv ? `ACTIVE RESUME EXCERPT:\n${activeCv.text.slice(0, 1_400)}` : '',
    hybridRag.items.length
      ? `RELEVANT EVIDENCE (RAG):\n${hybridRag.items.slice(0, 3).map((item, i) => `[${i + 1}] ${item.title}: ${String(item.excerpt ?? item.content ?? '').slice(0, 240)}`).join('\n')}`
      : '',
    qaBank.length
      ? `SAVED Q&A BANK:\n${qaBank.slice(0, 6).map((qa) => `- [${qa.scope === 'general' ? 'General' : qa.company ?? 'Company'}] Q: ${qa.question} | A: ${qa.answer}`).join('\n')}`
      : '',
    `APPLICATION HISTORY FOR ${job.company.toUpperCase()}:\n${
      repeatHistory.length
        ? repeatHistory.map((item) => `- ${item.role} (${item.status}${item.appliedAt ? `, applied ${item.appliedAt.slice(0, 10)}` : ''}, source: ${item.source})`).join('\n')
        : 'No other applications found for this company on the board or in the imported Google Drive history.'
    }`,
  ].filter(Boolean).join('\n\n---\n\n');

  const styleHint =
    style === 'shorter'
      ? 'Make the answer noticeably shorter and punchier (1–2 sentences max per question).'
      : style === 'human'
        ? 'Rewrite in a natural, conversational human voice: no em-dashes, no corporate buzzwords, no AI clichés.'
        : 'Write natural, human, copy-ready answers with zero AI clichés or corporate fluff.';

  const systemPrompt = [
    'You are a local Application Form Assistant helping a software engineer fill out real job application questions.',
    'STRICT RULES:',
    '1. Ground EVERY fact in the provided Candidate Profile, Active Resume, RAG Evidence, and Saved Q&A Bank. NEVER invent years of experience, tools, or credentials.',
    '2. If a screening question asks for something the candidate does NOT have (e.g., 5 years of pure ML/Data Engineering or C1 German), advise answering honestly ("No") and briefly explain why.',
    '3. If the user pasted a screenshot of multiple form fields (detected via OCR), answer each field clearly in order using numbered items so they can copy-paste straight into the form.',
    '4. For open-ended questions (like "Why this company?"), give a crisp, ready-to-paste answer.',
    `5. Style: ${styleHint}`,
    '6. Never use emojis.',
    '',
    contextBlocks,
  ].join('\n');

  const userDisplayContent = trimmedMessage || 'Answer the form questions from this screenshot.';
  const llmUserPrompt = extractedText
    ? `${userDisplayContent}\n\n[Extracted form screenshot text via macOS Vision OCR]:\n${extractedText}`
    : userDisplayContent;

  let replyText = '';
  let usedModel = null;

  if (chatFn) {
    const out = await chatFn({ systemPrompt, priorMessages, userPrompt: llmUserPrompt });
    replyText = stripThinking(out.text);
    usedModel = out.model ?? 'custom';
  } else {
    const apiKey = configuredKey || (localProvider ? 'ollama' : '');
    if (!apiKey) {
      throw serviceError('Configure local Ollama or OPENAI_API_KEY to use the Application Assistant.', 424, 'AI_UNAVAILABLE');
    }
    usedModel = localProvider
      ? (env.CAREER_ASSISTANT_MODEL?.trim() || DEFAULT_LOCAL_ASSISTANT_MODEL)
      : (env.CAREER_ASSISTANT_MODEL?.trim() || env.CAREER_RESUME_MODEL?.trim() || DEFAULT_CLOUD_MODEL);

    const imageBase64 = useNativeLocalVision && parsedImage ? parsedImage.buffer.toString('base64') : null;
    const buildMessages = (withImage, ocrTextOverride = extractedText) => {
      const promptText = ocrTextOverride
        ? `${userDisplayContent}\n\n[Extracted form screenshot text via macOS Vision OCR]:\n${ocrTextOverride}`
        : userDisplayContent;
      const userMsg = withImage && imageBase64
        ? { role: 'user', content: promptText, images: [imageBase64] }
        : { role: 'user', content: promptText };
      return [
        { role: 'system', content: systemPrompt },
        ...priorMessages.map((m) => ({ role: m.role, content: m.content })),
        userMsg,
      ];
    };

    try {
      if (localProvider) {
        const ollamaRoot = baseURL.replace(/\/v1\/?$/, '').replace(/\/$/, '');
        const callLocalChat = async (modelName, reqMessages) => {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 90_000);
          try {
            const res = await fetch(`${ollamaRoot}/api/chat`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                model: modelName,
                stream: false,
                think: false,
                keep_alive: '10m',
                options: { temperature: 0.2, num_predict: 600, num_ctx: 4096 },
                messages: reqMessages,
              }),
              signal: controller.signal,
            });
            if (!res.ok) {
              const body = await res.text().catch(() => '');
              const err = new Error(`HTTP ${res.status} ${body.slice(0, 200)}`);
              err.status = res.status;
              throw err;
            }
            const data = await res.json();
            return stripThinking(data?.message?.content ?? '');
          } finally {
            clearTimeout(timer);
          }
        };

        const candidates = [
          usedModel,
          ...FALLBACK_LOCAL_MODELS,
          ...(env.CAREER_RESUME_MODEL?.trim() ? [env.CAREER_RESUME_MODEL.trim()] : []),
        ].filter((value, index, list) => value && list.indexOf(value) === index);

        let lastErr = null;
        for (const candidate of candidates) {
          try {
            usedModel = candidate;
            const reqMessages = buildMessages(Boolean(imageBase64 && !extractedText));
            replyText = await callLocalChat(candidate, reqMessages);
            if (replyText) break;
          } catch (err) {
            lastErr = err;
            if (imageBase64 && !extractedText) {
              try {
                extractedText = await ocrFn(imageDataUrl);
                replyText = await callLocalChat(candidate, buildMessages(false, extractedText));
                if (replyText) break;
              } catch (ocrErr) {
                lastErr = ocrErr;
              }
            }
          }
        }
        if (!replyText && lastErr) throw lastErr;
      } else {
        const messages = buildMessages(false);
        const client = new OpenAI({
          apiKey,
          baseURL,
          timeout: 30_000,
          maxRetries: 0,
        });
        const response = await client.chat.completions.create({
          model: usedModel,
          temperature: 0.3,
          max_tokens: 1_200,
          messages,
        });
        replyText = stripThinking(response.choices?.[0]?.message?.content ?? '');
      }
    } catch (error) {
      const detail = error instanceof Error ? error.message : 'AI provider unreachable';
      throw serviceError(
        localProvider
          ? `Could not reach local Ollama (${usedModel}): ${detail}`
          : `Assistant request failed: ${detail}`,
        502,
        'AI_PROVIDER_ERROR',
      );
    }
  }

  if (!replyText) {
    throw serviceError('The model returned an empty answer. Try again.', 502, 'EMPTY_ANSWER');
  }

  const userMessage = repository.appendJobChatMessage({
    applicationId: job.id,
    role: 'user',
    content: userDisplayContent,
    extractedText,
    imageDataUrl,
  });

  const assistantMessage = repository.appendJobChatMessage({
    applicationId: job.id,
    role: 'assistant',
    content: replyText,
  });

  return {
    userMessage,
    assistantMessage,
    extractedText,
    model: usedModel,
  };
}

function tokenizeQuery(text) {
  return String(text ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .split(/[^a-z0-9+#.-]+/)
    .filter((t) => t.length >= 2);
}

export async function askBoardAssistant({
  repository,
  message = '',
  history = [],
  env = process.env,
  chatFn = null,
}) {
  const question = String(message ?? '').trim();
  if (!question) throw serviceError('Ask a question about your applications.', 400, 'EMPTY_PROMPT');

  const applications = repository.listApplications?.('') ?? [];
  const profileState = repository.profiles.read();
  const historicalCompanies = profileState.historicalCompanies ?? [];

  const stageCounts = {};
  for (const app of applications) {
    stageCounts[app.status] = (stageCounts[app.status] ?? 0) + 1;
  }

  const queryLower = question.toLowerCase();
  const queryTokens = tokenizeQuery(question);

  let topJobs;
  let retrievalMode = 'lexical';

  if (repository.embeddings?.rankApplicationsHybrid) {
    const ragResult = await repository.embeddings.rankApplicationsHybrid(question, applications, {
      limit: 8,
      env,
    });
    topJobs = ragResult.items;
    retrievalMode = ragResult.retrievalMode;
  } else {
    const scoredJobs = applications.map((app) => {
      const companyLower = (app.company ?? '').toLowerCase();
      const roleLower = (app.role ?? '').toLowerCase();
      const statusLower = (app.status ?? '').toLowerCase();
      const docText = `${app.company} ${app.role} ${app.status} ${app.location ?? ''} ${app.jobSummary ?? app.jobDescription ?? ''}`.toLowerCase();
      let score = 0;
      if (companyLower && queryLower.includes(companyLower)) score += 30;
      if (roleLower && queryLower.includes(roleLower)) score += 15;
      for (const tok of queryTokens) {
        if (companyLower.includes(tok)) score += 10;
        else if (roleLower.includes(tok)) score += 5;
        else if (statusLower.includes(tok)) score += 4;
        else if (docText.includes(tok)) score += 2;
      }
      if (/follow[- ]?up|outreach|mensagem|enviei|sent/i.test(question) && (app.status === 'Aplicado' || app.status === 'Follow-up')) {
        score += 8;
      }
      return { app, score };
    });

    scoredJobs.sort((a, b) => b.score - a.score);
    topJobs = scoredJobs.slice(0, 8).map((entry) => entry.app);
  }

  const matchingHistory = historicalCompanies.filter((item) => {
    const name = String(item.company ?? '').toLowerCase();
    return name && (queryLower.includes(name) || queryTokens.some((tok) => tok.length >= 3 && name.includes(tok)));
  });

  const boardIndex = applications
    .map((app) => `- ${app.company} | ${app.role} | Stage: ${app.status}${app.appliedAt ? ` | Applied: ${app.appliedAt.slice(0, 10)}` : ''}${app.status === 'Aplicado' || app.status === 'Follow-up' ? ` | Outreach: ${app.hiringContact?.sentAt ? 'sent' : 'pending'}` : ''}`)
    .join('\n');

  const topRagBlocks = topJobs
    .map((app, i) => `[JOB ${i + 1}] ${app.company} - ${app.role}\nStage: ${app.status} | Location: ${app.location ?? 'Unspecified'}${app.appliedAt ? ` | Applied: ${app.appliedAt.slice(0, 10)}` : ''}${app.hiringContact?.name ? ` | Contact: ${app.hiringContact.name}` : ''} | Outreach sent: ${app.hiringContact?.sentAt ? 'Yes' : 'No'}\nDetails:\n${String(app.jobSummary || app.jobDescription || '').slice(0, 550)}`)
    .join('\n\n---\n\n');

  const systemPrompt = [
    'You are the Global Board Assistant inside Career Intelligence. Answer questions strictly from the saved job applications and historical company records below.',
    'RULES:',
    '1. NEVER invent companies, applications, statuses, dates, or tech stack requirements not present in the provided records.',
    '2. If asked whether the user applied to a company, check BOTH the All Applications Index AND Historical Drive Companies.',
    '3. When listing jobs or statuses, be concise, structured (bullet points), and cite the exact company, role, and stage.',
    '4. Respond in the same language as the user question (Portuguese or English). Never use emojis.',
    '',
    `PIPELINE SUMMARY (Total: ${applications.length}): ${JSON.stringify(stageCounts)}`,
    '',
    `ALL APPLICATIONS INDEX:\n${boardIndex || '(No saved applications yet)'}`,
    matchingHistory.length
      ? `\nMATCHING HISTORICAL DRIVE APPLICATIONS:\n${matchingHistory.map((h) => `- ${h.company} (${h.count} prior application(s): ${(h.roles ?? []).join(', ')})`).join('\n')}`
      : '',
    `\nTOP MATCHING JOB DOCUMENTS (RAG):\n${topRagBlocks || '(None)'}`,
  ].filter(Boolean).join('\n');

  let replyText = '';
  let usedModel = null;
  const prior = Array.isArray(history)
    ? history.slice(-6).filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
    : [];

  if (chatFn) {
    const out = await chatFn({ systemPrompt, priorMessages: prior, userPrompt: question });
    replyText = stripThinking(out?.text ?? '');
    usedModel = out?.model ?? 'custom';
  } else {
    const configuredBase = env.OPENAI_BASE_URL?.trim();
    const configuredKey = env.OPENAI_API_KEY?.trim();
    const baseURL = configuredBase || (configuredKey ? 'https://api.openai.com/v1' : DEFAULT_LOCAL_BASE_URL);
    const localProvider = isLocalBaseUrl(baseURL);
    const apiKey = configuredKey || (localProvider ? 'ollama' : '');
    if (!apiKey) {
      throw serviceError('Configure local Ollama or OPENAI_API_KEY to use the Board Assistant.', 424, 'AI_UNAVAILABLE');
    }

    usedModel = localProvider
      ? (env.CAREER_ASSISTANT_MODEL?.trim() || DEFAULT_LOCAL_ASSISTANT_MODEL)
      : (env.CAREER_ASSISTANT_MODEL?.trim() || env.CAREER_RESUME_MODEL?.trim() || DEFAULT_CLOUD_MODEL);

    const reqMessages = [
      { role: 'system', content: systemPrompt },
      ...prior.map((m) => ({ role: m.role, content: m.content })),
      { role: 'user', content: question },
    ];

    try {
      if (localProvider) {
        const ollamaRoot = baseURL.replace(/\/v1\/?$/, '').replace(/\/$/, '');
        const candidates = [usedModel, ...FALLBACK_LOCAL_MODELS].filter((v, i, l) => v && l.indexOf(v) === i);
        let lastErr = null;
        for (const candidate of candidates) {
          try {
            usedModel = candidate;
            const controller = new AbortController();
            const timer = setTimeout(() => controller.abort(), 90_000);
            try {
              const res = await fetch(`${ollamaRoot}/api/chat`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  model: candidate,
                  stream: false,
                  think: false,
                  keep_alive: '10m',
                  options: { temperature: 0.15, num_predict: 550, num_ctx: 4096 },
                  messages: reqMessages,
                }),
                signal: controller.signal,
              });
              if (!res.ok) throw new Error(`HTTP ${res.status}`);
              const data = await res.json();
              replyText = stripThinking(data?.message?.content ?? '');
              if (replyText) break;
            } finally {
              clearTimeout(timer);
            }
          } catch (err) {
            lastErr = err;
          }
        }
        if (!replyText && lastErr) throw lastErr;
      } else {
        const client = new OpenAI({ apiKey, baseURL, timeout: 30_000, maxRetries: 0 });
        const response = await client.chat.completions.create({
          model: usedModel,
          temperature: 0.2,
          max_tokens: 900,
          messages: reqMessages,
        });
        replyText = stripThinking(response.choices?.[0]?.message?.content ?? '');
      }
    } catch (error) {
      const detail = error instanceof Error ? error.message : 'AI provider unreachable';
      throw serviceError(
        localProvider ? `Could not reach local Ollama (${usedModel}): ${detail}` : `Assistant failed: ${detail}`,
        502,
        'AI_PROVIDER_ERROR',
      );
    }
  }

  return {
    reply: replyText || 'I could not find a clear answer in your saved applications.',
    matchedJobs: topJobs.slice(0, 4).map((app) => ({
      id: app.id,
      company: app.company,
      role: app.role,
      status: app.status,
    })),
    retrievalMode,
    model: usedModel,
  };
}
