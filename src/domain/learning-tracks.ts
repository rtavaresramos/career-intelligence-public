import type { CareerTrackId } from './ai-field-guide.ts';

export interface LearningMaterial {
  label: string;
  url: string;
}

export interface LearningLesson {
  id: string;
  title: string;
  author: string;
  description: string;
  durationSeconds: number;
  url: string;
  video: boolean;
  extra?: LearningMaterial;
}

export interface LearningModule {
  title: string;
  lessons: LearningLesson[];
}

export interface LearningTrack {
  id: string;
  careerTrackId?: CareerTrackId;
  title: string;
  description: string;
  modules: LearningModule[];
}

export interface FlattenedLesson extends LearningLesson {
  module: string;
  index: number;
}

export interface LearningTrackProgress {
  selected?: string;
  completed?: string[];
}

export type LearningProgressStore = {
  trackId?: string;
} & Record<string, LearningTrackProgress | string | undefined>;

const STORAGE_KEY = 'learning-player:v1';

const video = (
  id: string,
  title: string,
  author: string,
  description: string,
  durationSeconds: number,
  extra?: [string, string],
): LearningLesson => ({
  id,
  title,
  author,
  description,
  durationSeconds,
  url: `https://www.youtube.com/watch?v=${id}`,
  video: true,
  ...(extra ? { extra: { label: extra[0], url: extra[1] } } : {}),
});

const course = (
  id: string,
  url: string,
  title: string,
  author: string,
  description: string,
  durationSeconds: number,
): LearningLesson => ({
  id,
  url,
  title,
  author,
  description,
  durationSeconds,
  video: false,
});

export const LEARNING_TRACKS: readonly LearningTrack[] = [
  {
    id: 'ai-agents',
    title: 'AI Agents in Production',
    description: 'Build your first AI agent and take it from a Python prototype to production.',
    modules: [
      {
        title: 'Foundations',
        lessons: [
          video(
            'ygXn5nV5qFc',
            'Python for AI - Full Beginner Course',
            'Dave Ebbelaar',
            'Start with Python for AI. Skip this lesson if you already write Python confidently.',
            18931,
          ),
          video(
            '7AMjmCTumuo',
            'Python FastAPI Tutorial, Part 1',
            'Corey Schafer',
            'Learn how to expose your application as an API.',
            1433,
          ),
          course(
            'generative-ai',
            'https://www.coursera.org/professional-certificates/generative-ai-for-software-development',
            'Generative AI for Software Development',
            'DeepLearning.AI',
            'Explore the professional certificate on Coursera.',
            34 * 3600,
          ),
          video(
            'kgCrUtTO3sQ',
            '21 AI Engineering Concepts',
            'Jam With AI',
            'Get an overview of RAG, agents, and evaluation.',
            2496,
            ['Chapter index', 'https://zolotube.com/watch?v=kgCrUtTO3sQ'],
          ),
        ],
      },
      {
        title: 'RAG and Agents',
        lessons: [
          video(
            'wd7TZ4w1mSw',
            'RAG from Scratch - Part 1',
            'LangChain',
            'Start with the overview, then build your first RAG pipeline with the series notebooks.',
            313,
            ['Official notebooks', 'https://github.com/langchain-ai/rag-from-scratch'],
          ),
          video(
            'F8NKVhkZZWI',
            'What are AI Agents?',
            'IBM Technology',
            'Get a short introduction to agents before the next course.',
            748,
          ),
          video(
            'sNvuH-iTi4c',
            'AI Agents in 38 Minutes',
            'Marina Wyss',
            'Explore how agents plan and use tools.',
            2286,
          ),
          video(
            'jGg_1h0qzaM',
            'LangGraph Complete Course for Beginners',
            'freeCodeCamp',
            'Implement an agent workflow in Python.',
            11391,
          ),
          video(
            'bK1clrG-boc',
            'AI Agent Memory: 7 Types Explained in 12 Minutes',
            'Jam With AI',
            'Study memory after you have a working agent workflow.',
            726,
          ),
          video(
            'tzrwxLNHtRY',
            'Model Context Protocol Clearly Explained',
            'Codebasics',
            'Connect an agent to tools and data sources through MCP.',
            904,
          ),
          video(
            'e2zIr_2JMbE',
            'Master ALL 20 Agentic AI Design Patterns',
            'Mark Kashef',
            'Compare the patterns with the simple agent you have built.',
            3821,
          ),
        ],
      },
      {
        title: 'Evaluation, Safety, and Production',
        lessons: [
          course(
            'evaluating-agents',
            'https://www.deeplearning.ai/courses/evaluating-ai-agents',
            'Evaluating AI Agents',
            'DeepLearning.AI',
            'Create test cases to assess your agent performance.',
            136 * 60,
          ),
          video(
            '3DfV6URqrZA',
            'NeMo Guardrails - Tame your LLM without Prompt Engineering',
            'Coding Crashcourses',
            'Explore NeMo Guardrails to enforce safety and topic boundaries.',
            1092,
            ['Official NeMo Guardrails documentation', 'https://docs.nvidia.com/nemo/guardrails/latest/'],
          ),
          video(
            'cvPEiPt7HXo',
            'Large Language Model Operations (LLMOps) Explained',
            'IBM Technology',
            'Learn the basics of operating LLM applications.',
            415,
          ),
          video(
            'sKzL0wSN9vQ',
            'How a Production AI Agent System Actually Works',
            'Jam With AI',
            'See how the pieces fit together in a production architecture.',
            701,
          ),
          video(
            '0jCss9xfOiw',
            'AI System Design: 7 Patterns Explained in 17 Minutes',
            'Jam With AI',
            'Review the architectural decisions with your own project in mind.',
            1031,
          ),
        ],
      },
      {
        title: 'Specialization',
        lessons: [
          video(
            'CcrC5zSv1iA',
            'LLM Fine-Tuning Course - From Supervised FT to RLHF, LoRA, and Multimodal',
            'freeCodeCamp',
            'Study fine-tuning after you have evaluations to measure whether it improves your agent.',
            42986,
          ),
        ],
      },
    ],
  },
  {
    id: 'frontend-to-ai',
    careerTrackId: 'frontend-to-ai',
    title: 'Frontend / Full-Stack → AI Engineer',
    description: 'Core 20% = 80% transition path from TypeScript/React into production AI engineering (grounded in the AI Engineering Field Guide).',
    modules: [
      {
        title: '1. Backend & AI APIs',
        lessons: [
          video(
            '7AMjmCTumuo',
            'Python FastAPI Tutorial, Part 1',
            'Corey Schafer',
            'Pair your TypeScript/Node.js BFF skills with FastAPI to expose clean, typed AI endpoints.',
            1433,
          ),
          video(
            'kgCrUtTO3sQ',
            '21 AI Engineering Concepts',
            'Jam With AI',
            'Build a mental map of structured outputs, tool calling, RAG, agents, and evaluation.',
            2496,
            ['Chapter index', 'https://zolotube.com/watch?v=kgCrUtTO3sQ'],
          ),
        ],
      },
      {
        title: '2. RAG, Embeddings & Hybrid Search',
        lessons: [
          video(
            'wd7TZ4w1mSw',
            'RAG from Scratch - Part 1',
            'LangChain',
            'Learn chunking, embeddings, and retrieval pipelines before adding framework abstractions.',
            313,
            ['Official notebooks', 'https://github.com/langchain-ai/rag-from-scratch'],
          ),
          course(
            'llm-zoomcamp-track',
            'https://github.com/DataTalksClub/llm-zoomcamp',
            'LLM Zoomcamp - End-to-End RAG & Vector Search',
            'DataTalks.Club',
            'Hands-on open-source curriculum covering search engines, vector DBs, evaluation, and monitoring.',
            20 * 3600,
          ),
        ],
      },
      {
        title: '3. Agents, MCP & Production Patterns',
        lessons: [
          video(
            'sNvuH-iTi4c',
            'AI Agents in 38 Minutes',
            'Marina Wyss',
            'Understand planning, tool use, and when a simple workflow beats a full autonomous agent.',
            2286,
          ),
          video(
            'tzrwxLNHtRY',
            'Model Context Protocol Clearly Explained',
            'Codebasics',
            'Connect AI apps cleanly to external tools and local/enterprise data via MCP.',
            904,
          ),
          video(
            'sKzL0wSN9vQ',
            'How a Production AI Agent System Actually Works',
            'Jam With AI',
            'See how UI, backend orchestration, memory, and observability fit together end-to-end.',
            701,
          ),
        ],
      },
      {
        title: '4. Evaluation & Hiring Differentiators',
        lessons: [
          course(
            'evaluating-agents-track',
            'https://www.deeplearning.ai/courses/evaluating-ai-agents',
            'Evaluating AI Agents (69% AI-First Hiring Signal)',
            'DeepLearning.AI',
            'Build golden datasets and automated evals — the #1 differentiator in 2026 interviews and take-homes.',
            136 * 60,
          ),
          video(
            'cvPEiPt7HXo',
            'Large Language Model Operations (LLMOps) Explained',
            'IBM Technology',
            'Master latency, token cost tracking, prompt versioning, and production monitoring.',
            415,
          ),
          video(
            '0jCss9xfOiw',
            'AI System Design: 7 Patterns Explained in 17 Minutes',
            'Jam With AI',
            'Prepare for AI System Design interviews with caching, routing, fallbacks, and guardrails.',
            1031,
          ),
        ],
      },
    ],
  },
];

export const LEARNING_VIDEO_MATERIALS: Record<string, readonly LearningMaterial[]> = {
  ygXn5nV5qFc: [
    { label: 'Course handbook', url: 'https://go.datalumina.com/cm5P6b6' },
    { label: 'Course resources', url: 'https://go.datalumina.com/M2YfRW3' },
  ],
  '7AMjmCTumuo': [
    { label: 'FastAPI tutorial source code', url: 'https://github.com/CoreyMSchafer/FastAPI-01-Getting-Started' },
    { label: 'FastAPI tutorial series', url: 'https://www.youtube.com/playlist?list=PL-osiE80TeTsak-c-QsVeg0YYG_0TeyXI' },
    { label: 'uv setup tutorial', url: 'https://youtu.be/AMdG7IjgSPM' },
  ],
  kgCrUtTO3sQ: [
    { label: 'Written guide and concept diagrams', url: 'https://jamwithai.substack.com/p/20-ai-engineering-concepts-explained' },
    { label: 'Beginner local RAG project', url: 'https://github.com/jamwithai/beginner-local-rag-system' },
    { label: 'Production Agentic RAG course repository', url: 'https://github.com/jamwithai/production-agentic-rag-course' },
  ],
  wd7TZ4w1mSw: [
    { label: 'Notebook for Parts 1–4', url: 'https://github.com/langchain-ai/rag-from-scratch/blob/main/rag_from_scratch_1_to_4.ipynb' },
    { label: 'Lesson slides', url: 'https://docs.google.com/presentation/d/1C9IaAwHoWcc4RSTqo-pCoN3h0nCgqV2JEYZUJunv_9Q/edit?usp=sharing' },
  ],
  F8NKVhkZZWI: [
    { label: 'IBM interactive demo', url: 'https://ibm.biz/BdKsEf' },
  ],
  'sNvuH-iTi4c': [
    { label: 'Agent system architecture reference', url: 'https://gerred.github.io/building-an-agentic-system/core-architecture.html' },
    { label: 'CrewAI course used for slides and examples', url: 'https://www.deeplearning.ai/courses/design-develop-and-deploy-multi-agent-systems-with-crewai/' },
    { label: 'Agentic AI course used for slides and examples', url: 'https://learn.deeplearning.ai/courses/agentic-ai/information' },
  ],
  jGg_1h0qzaM: [
    { label: 'LangGraph course source code', url: 'https://github.com/iamvaibhavmehra/LangGraph-Course-freeCodeCamp' },
  ],
  'bK1clrG-boc': [
    { label: 'Companion article on the seven types of agent memory', url: 'https://jamwithai.substack.com/p/agent-memory-the-7-types-you-should' },
  ],
  tzrwxLNHtRY: [
    { label: 'Python MCP client example', url: 'https://github.com/modelcontextprotocol/python-sdk/blob/main/examples/clients/simple-chatbot/mcp_simple_chatbot/main.py' },
    { label: 'Google Maps MCP server example', url: 'https://github.com/modelcontextprotocol/servers-archived/blob/main/src/google-maps/index.ts#L297' },
    { label: 'MCP schema used in the lesson', url: 'https://github.com/modelcontextprotocol/modelcontextprotocol/blob/main/schema/2024-11-05/schema.ts' },
    { label: 'Python MCP server examples', url: 'https://github.com/modelcontextprotocol/python-sdk/tree/main/examples/servers' },
    { label: 'MCP example servers', url: 'https://modelcontextprotocol.io/examples' },
    { label: 'MCP Inspector documentation', url: 'https://modelcontextprotocol.io/docs/tools/inspector' },
    { label: 'Build Your First MCP Server tutorial', url: 'https://youtu.be/jLM6n4mdRuA' },
  ],
  e2zIr_2JMbE: [
    { label: 'Course assets on Gumroad', url: 'https://markkashef.gumroad.com/l/agenticdesignpatterns' },
  ],
  '3DfV6URqrZA': [
    { label: 'NeMo Guardrails tutorial source code', url: 'https://github.com/Coding-Crashkurse/NeMo-Guardrails' },
  ],
  cvPEiPt7HXo: [
    { label: 'IBM guide to LLMOps', url: 'https://www.ibm.com/think/topics/llmops' },
  ],
  '0jCss9xfOiw': [
    { label: 'Companion article on system design patterns', url: 'https://jamwithai.substack.com/p/system-design-for-ai-engineers-7' },
    { label: 'Beginner local RAG project', url: 'https://github.com/jamwithai/beginner-local-rag-system' },
    { label: 'Production Agentic RAG course repository', url: 'https://github.com/jamwithai/production-agentic-rag-course' },
  ],
  CcrC5zSv1iA: [
    { label: 'Fine-tuning course source code', url: 'https://github.com/sunnysavita10/Complete-LLM-Finetuning' },
  ],
};

export function flattenTrackLessons(track: LearningTrack): FlattenedLesson[] {
  let index = 0;
  return track.modules.flatMap((module) =>
    module.lessons.map((lesson) => ({
      ...lesson,
      module: module.title,
      index: index++,
    })),
  );
}

export function getLessonMaterials(lesson: LearningLesson): LearningMaterial[] {
  return [
    ...(LEARNING_VIDEO_MATERIALS[lesson.id] ?? []),
    ...(lesson.extra ? [lesson.extra] : []),
  ];
}

export function formatLessonDuration(seconds: number): string {
  const totalMinutes = Math.floor(seconds / 60);
  const remainder = String(seconds % 60).padStart(2, '0');
  if (totalMinutes < 60) return `${totalMinutes}:${remainder}`;
  const hours = Math.floor(totalMinutes / 60);
  const minutes = String(totalMinutes % 60).padStart(2, '0');
  return `${hours}h ${minutes}m`;
}

export function formatTotalHours(seconds: number): string {
  const hours = seconds / 3600;
  if (hours < 1) return `${Math.round(seconds / 60)}m`;
  return `${hours.toFixed(hours >= 10 ? 0 : 1)}h`;
}

export function readLearningProgress(): LearningProgressStore {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function writeLearningProgress(next: LearningProgressStore): boolean {
  if (typeof window === 'undefined') return false;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    return true;
  } catch {
    return false;
  }
}
