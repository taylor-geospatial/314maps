// Paragraph shaping for generated answer prose (`public/answers/<id>.json`).
//
// The answer payloads store `summary` as one unbroken string -- 1.1k to 3.6k
// characters, no newlines anywhere in the 50 published files -- because the
// generator writes a single DuckDB-derived narrative per question. Rendered as
// one <p> that is a 20-line wall of text that pushes the interactive map off a
// 900px-tall laptop viewport, so both renderers (the Vue view
// `SaQuestionAnswer.vue` and the static page from `scripts/generate-seo.mjs`)
// shape it here instead: real paragraphs, lead paragraph visible, the rest
// behind a "Show more" button.
//
// Reflow only. These functions never reword, truncate or re-order the source
// text: concatenating the returned paragraphs with a single space returns the
// input with its internal whitespace collapsed.

// Target characters per paragraph. Sentences in these summaries run long (a
// typical one carries three or four statistics), so this lands most summaries
// on 2 sentences per paragraph and 3 to 6 paragraphs overall.
export const ANSWER_PARAGRAPH_TARGET = 320;

// A trailing group shorter than this is folded back into the paragraph before
// it rather than left dangling as a one-line orphan.
const MIN_TAIL = 120;

// Words that end in a period without ending a sentence. Lowercased, period
// stripped. Single letters ("U.S.", "e.g.") are handled separately.
const ABBREVIATIONS = new Set([
  'al', 'approx', 'ave', 'blvd', 'ca', 'cf', 'co', 'corp', 'ct', 'dept', 'dr',
  'est', 'etc', 'fig', 'ft', 'gen', 'inc', 'jr', 'ln', 'ltd', 'max', 'min',
  'mo', 'mr', 'mrs', 'ms', 'no', 'nos', 'pp', 'prof', 'rd', 'rep', 'rev',
  'sen', 'sq', 'sr', 'st', 'vs'
]);

function collapseWhitespace(text) {
  return String(text ?? '').replace(/\s+/g, ' ').trim();
}

// True when the period at `index` closes an abbreviation rather than a
// sentence: "St. Louis", "vs. the county", "U.S. Census", "e.g. tornado".
function isAbbreviationStop(text, index) {
  let start = index;
  while (start > 0 && /[A-Za-z]/.test(text[start - 1])) {
    start -= 1;
  }
  const word = text.slice(start, index);
  if (word.length === 0) {
    return false;
  }
  // A single letter is an initial ("U.S.", "A. Smith") -- never a stop.
  if (word.length === 1) {
    return true;
  }
  return ABBREVIATIONS.has(word.toLowerCase());
}

/**
 * Split prose into sentences, keeping each sentence's own punctuation.
 *
 * @param {string} text source prose
 * @returns {string[]} sentences, in order, with no empty entries
 */
export function splitSentences(text) {
  const prose = collapseWhitespace(text);
  if (!prose) {
    return [];
  }

  const sentences = [];
  let start = 0;
  // A stop is terminal punctuation, optional closing quote/bracket, whitespace,
  // then something that can open a sentence (capital, digit, $, quote, paren).
  const stopPattern = /[.!?]["')\]]*\s+(?=[A-Z0-9$"'(‘“])/g;
  let match = stopPattern.exec(prose);
  while (match) {
    const periodIndex = match.index;
    if (prose[periodIndex] === '.' && isAbbreviationStop(prose, periodIndex)) {
      match = stopPattern.exec(prose);
      continue;
    }
    const end = periodIndex + match[0].length;
    const sentence = prose.slice(start, end).trim();
    if (sentence) {
      sentences.push(sentence);
    }
    start = end;
    match = stopPattern.exec(prose);
  }

  const tail = prose.slice(start).trim();
  if (tail) {
    sentences.push(tail);
  }
  return sentences;
}

/**
 * Shape one answer field into display paragraphs.
 *
 * Honors blank-line breaks when the data has them (nothing published does yet,
 * so a future generator that writes real paragraphs wins automatically), and
 * otherwise groups whole sentences up to `target` characters.
 *
 * @param {string} text source prose
 * @param {{ target?: number }} [options] paragraph size target in characters
 * @returns {string[]} paragraphs, in order
 */
export function splitAnswerParagraphs(text, options = {}) {
  const target = Number(options.target) > 0 ? Number(options.target) : ANSWER_PARAGRAPH_TARGET;
  const raw = String(text ?? '');
  if (!raw.trim()) {
    return [];
  }

  const authored = raw.split(/\n\s*\n+/).map(collapseWhitespace).filter(Boolean);
  if (authored.length > 1) {
    return authored;
  }

  const sentences = splitSentences(raw);
  if (sentences.length <= 1) {
    return sentences.length === 1 ? sentences : [collapseWhitespace(raw)];
  }

  const paragraphs = [];
  let buffer = '';
  for (const sentence of sentences) {
    buffer = buffer ? `${buffer} ${sentence}` : sentence;
    if (buffer.length >= target) {
      paragraphs.push(buffer);
      buffer = '';
    }
  }
  if (buffer) {
    // Don't leave a one-line orphan at the end.
    if (paragraphs.length > 0 && buffer.length < MIN_TAIL) {
      paragraphs[paragraphs.length - 1] = `${paragraphs[paragraphs.length - 1]} ${buffer}`;
    }
    else {
      paragraphs.push(buffer);
    }
  }
  return paragraphs;
}
