import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  CAREER_TRACK_META,
  CURATED_FIELD_GUIDE_RESOURCES,
  DEMO_DIAGNOSTIC_PERSONAS,
  classifyRoleArchetype,
  evaluateSkillRadar,
  hasAiEvaluationSignal,
  recommendCareerTrack,
} from '../src/domain/ai-field-guide.ts';
import { LEARNING_TRACKS, flattenTrackLessons } from '../src/domain/learning-tracks.ts';

const ALL_TRACK_IDS = [
  'frontend-to-ai',
  'backend-to-ai',
  'data-eng-to-ai',
  'ds-to-ai',
  'ml-to-ai',
];

test('recommendCareerTrack deterministically maps each engineering background to its primary track', () => {
  const cases = [
    ['frontend', 'frontend-to-ai'],
    ['fullstack', 'frontend-to-ai'],
    ['backend', 'backend-to-ai'],
    ['data-engineering', 'data-eng-to-ai'],
    ['data-science', 'ds-to-ai'],
    ['ml-engineering', 'ml-to-ai'],
  ];

  for (const [background, expectedTrack] of cases) {
    const result = recommendCareerTrack({
      background,
      aiExperience: 'api-demos',
      coreTools: [],
      methodologies: [],
      targetRole: 'AI Engineer',
      searchPhase: 'applying',
    });
    assert.equal(result.primaryTrack, expectedTrack);
    assert.equal(result.secondaryTracks.length, 2);
    assert.ok(!result.secondaryTracks.includes(expectedTrack));
    assert.ok(result.reason.includes(CAREER_TRACK_META[expectedTrack].uniqueEdge));
  }

  const otherBackend = recommendCareerTrack({
    background: 'other',
    aiExperience: 'none',
    coreTools: ['Python / FastAPI', 'PostgreSQL / Redis', 'Docker / Cloud / K8s'],
    methodologies: ['API & System Architecture'],
    targetRole: '  ',
    searchPhase: 'exploring',
  });
  assert.equal(otherBackend.primaryTrack, 'backend-to-ai');
  assert.equal(otherBackend.targetRole, 'AI Engineer');
});

test('evaluateSkillRadar cross-references both saved Profile and Diagnostic tools', () => {
  const empty = evaluateSkillRadar(null, null);
  assert.ok(empty.every((skill) => !skill.presentInProfile));

  const diagnosticOnly = evaluateSkillRadar(null, {
    coreTools: ['TypeScript / React', 'Docker / Cloud / K8s', 'Vector DBs / Embeddings'],
    methodologies: ['Evaluation & Testing'],
    targetRole: 'AI Product Engineer',
  });
  const byId = Object.fromEntries(diagnosticOnly.map((s) => [s.id, s.presentInProfile]));
  assert.equal(byId['python-or-ts'], true);
  assert.equal(byId['docker-cloud'], true);
  assert.equal(byId['rag-search'], true);
  assert.equal(byId['evals'], true);
  assert.equal(byId['agents-mcp'], false);
});

test('classifyRoleArchetype and hasAiEvaluationSignal identify AI-First roles and eval signals', () => {
  assert.equal(
    classifyRoleArchetype({ role: 'Forward Deployed AI Engineer', jobDescription: '' }).id,
    'fde',
  );
  assert.equal(
    classifyRoleArchetype({ role: 'Senior AI Product Engineer', jobDescription: 'Build RAG and MCP tools' }).id,
    'ai-first',
  );
  assert.equal(
    classifyRoleArchetype({ role: 'Foundation Model Research Scientist', jobDescription: 'RLHF pre-training' }).id,
    'ml-training',
  );
  assert.equal(
    classifyRoleArchetype({ role: 'Senior Frontend Engineer', jobDescription: 'React and CSS design system' }).id,
    'product-eng',
  );

  assert.equal(hasAiEvaluationSignal('Built golden dataset and regression evals with Langfuse'), true);
  assert.equal(hasAiEvaluationSignal('Built responsive landing pages in React'), false);
});

test('5-track catalog covers playlists, reading sets, and demo personas for every CareerTrackId', () => {
  for (const trackId of ALL_TRACK_IDS) {
    const playlist = LEARNING_TRACKS.find((track) => track.careerTrackId === trackId);
    assert.ok(playlist, `Missing learning playlist for ${trackId}`);
    assert.ok(flattenTrackLessons(playlist).length >= 5, `Expected at least 5 lessons for ${trackId}`);

    const trackReading = CURATED_FIELD_GUIDE_RESOURCES.filter((res) => res.tracks?.includes(trackId));
    assert.ok(trackReading.length >= 1, `Missing curated reading resource for ${trackId}`);

    const persona = DEMO_DIAGNOSTIC_PERSONAS.find(
      (preset) => recommendCareerTrack(preset.input).primaryTrack === trackId,
    );
    assert.ok(persona, `Missing Demo persona for ${trackId}`);
  }
});
