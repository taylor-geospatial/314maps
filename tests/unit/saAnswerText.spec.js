import { readdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { ANSWER_PARAGRAPH_TARGET, splitAnswerParagraphs, splitSentences } from '../../src/utils/saAnswerText';

const ANSWERS_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '../../public/answers');

const collapse = text => String(text).replace(/\s+/g, ' ').trim();

describe('saAnswerText.js paragraph shaping', () => {
  it('returns nothing for empty, blank or missing input', () => {
    expect(splitAnswerParagraphs(undefined)).toEqual([]);
    expect(splitAnswerParagraphs(null)).toEqual([]);
    expect(splitAnswerParagraphs('')).toEqual([]);
    expect(splitAnswerParagraphs('   \n  ')).toEqual([]);
  });

  it('leaves a single short sentence as one paragraph, so no toggle is offered', () => {
    const one = 'St. Louis has 314 ACS block groups.';
    expect(splitAnswerParagraphs(one)).toEqual([one]);
  });

  it('groups whole sentences into paragraphs at the character target', () => {
    const sentence = `Vacancy in ${'ward '.repeat(40)}rises.`;
    expect(sentence.length).toBeGreaterThan(ANSWER_PARAGRAPH_TARGET / 2);
    const paragraphs = splitAnswerParagraphs([sentence, sentence, sentence, sentence].join(' '));
    expect(paragraphs.length).toBeGreaterThan(1);
    for (const para of paragraphs) {
      expect(para.startsWith('Vacancy')).toBe(true);
      expect(para.endsWith('rises.')).toBe(true);
    }
    expect(paragraphs[0].length).toBeGreaterThanOrEqual(ANSWER_PARAGRAPH_TARGET);
  });

  it('never breaks on an abbreviation, an initial or a decimal point', () => {
    const prose = [
      'The model explains 16% of the variance in St. Louis block groups (R2=0.16).',
      'The U.S. Census Bureau publishes the same ACS fields for the county, e.g. tenure and vehicle access, vs. the city file.',
      'Mr. Smith of 1.5M records filed no. 4 last year.'
    ].join(' ');
    const sentences = splitSentences(prose);
    expect(sentences).toHaveLength(3);
    expect(sentences[0]).toContain('St. Louis');
    expect(sentences[1]).toContain('U.S. Census Bureau');
    expect(sentences[1]).toContain('e.g. tenure');
    expect(sentences[1]).toContain('vs. the city');
    expect(sentences[2]).toContain('Mr. Smith');
    expect(sentences[2]).toContain('no. 4');
  });

  it('ends a sentence on a lone grade or cluster letter, but keeps an address or name initial whole', () => {
    // Both shapes occur in the published answers: HOLC grades and MVA cluster
    // letters end sentences, while "620 N. Leffingwell Ave." and "Homer G.
    // Phillips House" must not be torn in half. What separates them is the word
    // before the letter.
    const grades = splitSentences(
      'Lead-line risk falls to 11.5% (B), 7.0% (C) and just 5.3% in D. The likely explanation is building age.'
    );
    expect(grades).toHaveLength(2);
    expect(grades[1]).toBe('The likely explanation is building age.');

    const clusters = splitSentences(
      'The median price is higher than clusters F, G, H, and I. That is a mechanical signal.'
    );
    expect(clusters).toHaveLength(2);
    expect(clusters[1]).toBe('That is a mechanical signal.');

    expect(splitSentences('Siren #632 (620 N. Leffingwell Ave.) has a BROKE solar panel.')).toHaveLength(1);
    expect(splitSentences('Siren #7630 (341 S. Newstead Ave.) has DEAD batteries.')).toHaveLength(1);
    expect(splitSentences('Led by the Homer G. Phillips House at 5.3m from the centerline.')).toHaveLength(1);
  });

  it('honors blank-line paragraphs when a future generator writes them', () => {
    const authored = 'First finding, stated plainly.\n\nSecond finding,\nwrapped across lines in the source.';
    expect(splitAnswerParagraphs(authored)).toEqual([
      'First finding, stated plainly.',
      'Second finding, wrapped across lines in the source.'
    ]);
  });

  it('folds a short trailing sentence into the previous paragraph instead of orphaning it', () => {
    const long = `Vacancy in ${'ward '.repeat(40)}rises.`;
    const paragraphs = splitAnswerParagraphs(`${long} ${long} It holds.`);
    expect(paragraphs.at(-1)).toContain('It holds.');
    expect(paragraphs.at(-1)).toContain('Vacancy');
  });

  it('reflows every published answer losslessly -- no rewording, no dropped text', () => {
    const files = readdirSync(ANSWERS_DIR).filter(name => name.endsWith('.json'));
    expect(files.length).toBeGreaterThan(0);

    let multiParagraph = 0;
    for (const name of files) {
      const answer = JSON.parse(readFileSync(resolve(ANSWERS_DIR, name), 'utf8'));
      for (const field of ['summary', 'caveats']) {
        const source = answer[field];
        if (!source) {
          continue;
        }
        const paragraphs = splitAnswerParagraphs(source);
        expect(paragraphs.join(' '), `${name} ${field}`).toBe(collapse(source));
        for (const para of paragraphs) {
          expect(para.trim(), `${name} ${field}`).toBe(para);
          expect(para.length, `${name} ${field}`).toBeGreaterThan(0);
        }
      }
      if (splitAnswerParagraphs(answer.summary).length > 1) {
        multiParagraph += 1;
      }
    }
    // Content sanity, not a contract: a future answer may legitimately be short
    // enough to stay one paragraph, so this only asserts the reflow is doing
    // something on the corpus it ships with.
    expect(multiParagraph).toBeGreaterThan(0);
  });
});
