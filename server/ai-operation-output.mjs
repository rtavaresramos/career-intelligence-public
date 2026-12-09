import { z } from 'zod';

const text = z.string().min(1).max(600);
const identifier = z.string().min(1).max(64);
const claim = z.strictObject({
  statement: z.string().min(1).max(240),
  source: z.enum(['C', 'E']),
  anchor: z.string().min(1).max(240),
});
const claims = z.array(claim).max(20);
const common = z.strictObject({
  requirements: z.array(z.strictObject({ id: identifier, required: z.boolean() })).max(40),
  supportedClaims: claims,
  gaps: z.array(identifier).max(40),
  clarifyingQuestions: z.array(text).max(20),
  abstention: z.boolean(),
});
const document = z.strictObject({ text: z.string().min(1).max(3000), evidence: claims });

export const operationContracts = {
  gap_analysis: {
    schema: common,
    instruction: 'Extract requirements and mark each unsupported capability as a gap; ask for real examples.',
  },
  document_variant: {
    schema: common.extend({ documents: z.strictObject({ cv: document, letter: document }).nullable() }),
    instruction: 'Return a CV and cover letter draft, each with its own evidence. Return documents null if evidence is insufficient for both. Distinguish facts from requests in the job description.',
  },
  role_suggestion: {
    schema: common.extend({ roles: z.array(z.strictObject({ title: text, rationale: text, evidence: claims })).max(6) }),
    instruction: 'Suggest optional role titles, each with rationale and evidence. With insufficient evidence, abstain with no titles or invented seniority.',
  },
  fit_explanation: {
    schema: common.extend({ fit: z.strictObject({ rationale: text, evidence: claims, gapIds: z.array(identifier).max(20) }).nullable() }),
    instruction: 'Explain the supported fit and gaps without changing ranking, removal, or eligibility. Return fit null if a supported explanation is unavailable.',
  },
  interview_prep: {
    schema: common.extend({ questions: z.array(z.strictObject({
      question: text, skill: text, requirementId: identifier, evidence: claims,
    })).max(10) }),
    instruction: 'Write interview practice questions only. Identify the requirement and skill behind each. An empty evidence list is allowed for a factual gap. Never write an answer on the candidate’s behalf.',
  },
};

export function operationOutputSchema(operation) {
  return operationContracts[operation]?.schema;
}

export function responseJsonSchema(operation) {
  const { $schema, ...schema } = z.toJSONSchema(operationOutputSchema(operation));
  return schema;
}
