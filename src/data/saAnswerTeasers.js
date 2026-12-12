// Precomputed one-sentence findings for the 50 St. Louis cross-dataset questions.
// Synced 1:1 from public/answers/<id>.json as `{ [questionId]: { shortAnswer, headline } }`.
//
// No St. Louis answers have been generated yet (public/answers/ is empty), so this
// is an empty stub that keeps the module contract: getAnswerTeaser/getAnswerHeadline
// always return '' when a question has no entry, and callers (SaAgentQuestions.vue,
// SaQuestionAnswer.vue) already fall back to the question's own `why`/`hook` copy
// in that case. SaQuestionAnswer.vue also renders the question + agent prompt
// gracefully on a 404 regardless. Populate this (and public/answers/<id>.json) as
// answers are generated; see scripts/generate-seo.mjs for how the per-question
// static pages consume public/answers/.

export const SA_ANSWER_TEASERS = {};

export function getAnswerTeaser(questionId) {
  if (!questionId) {
    return '';
  }
  const entry = SA_ANSWER_TEASERS[questionId];
  if (typeof entry === 'string') {
    return entry.trim();
  }
  if (entry && typeof entry.shortAnswer === 'string') {
    return entry.shortAnswer.trim();
  }
  return '';
}

export function getAnswerHeadline(questionId) {
  if (!questionId) {
    return '';
  }
  const entry = SA_ANSWER_TEASERS[questionId];
  if (entry && typeof entry.headline === 'string') {
    return entry.headline.trim();
  }
  return '';
}
