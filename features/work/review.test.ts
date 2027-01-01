import { describe, expect, it } from 'vitest';
import { readReview, REVIEW_FILE_LIMIT, reviewerPrompt, reviewNext } from './domain.ts';

const spec = {
  number: '004',
  title: 'Real images',
  request: 'Put real images on the home page',
  criteria: ['The home page shows our shop window', 'Credits are listed'],
};

describe('the review of a spec (019: C2, C3)', () => {
  it('gives the session the spec, the verifier, the points and the files, never tools', () => {
    const prompt = reviewerPrompt({
      spec,
      verdict: 'criterion 1 pass',
      points: ['Which criteria hold.', 'The next spec.'],
      next: 'propose',
      files: {
        '.pono/plan.yaml': 'phases: []',
        'LEARNINGS.md': 'x'.repeat(REVIEW_FILE_LIMIT + 50),
        'DECISIONS.md': null,
      },
    });
    expect(prompt).toContain('Spec 004: Real images');
    expect(prompt).toContain('2. Credits are listed');
    expect(prompt).toContain('Verifier: criterion 1 pass');
    expect(prompt).toContain('1. Which criteria hold.');
    expect(prompt).toContain('--- .pono/plan.yaml\nphases: []');
    expect(prompt).toContain('--- LEARNINGS.md (cut)');
    expect(prompt).not.toContain('DECISIONS.md');
    expect(prompt).not.toContain('What the person said');
    expect(prompt).toContain('Do not run commands');
    expect(prompt).toContain('Never validate');
    expect(prompt).toContain('an empty list when there is none');
    expect(prompt).toContain('write the next spec');
    // J2: a review proposed legal pages « à renseigner » (024e, C4).
    expect(prompt).toContain('never a placeholder such as « à compléter », « à renseigner »');
    // The person's words settle the verdict (037): the review never proposes to undo them.
    const told = reviewerPrompt({
      spec,
      verdict: 'criterion 1 fail',
      words: ['change: move the form down', 'yes: measured, good'],
      points: [],
      next: 'propose',
      files: {},
    });
    expect(told).toContain('the next spec never undoes it');
    expect(told.indexOf('- change: move')).toBeLessThan(told.indexOf('- yes: measured'));
    // What is already open is never proposed again (038, seen in the real run).
    const busy = reviewerPrompt({
      spec,
      verdict: null,
      open: ['020 CSV export'],
      points: [],
      next: 'propose',
      files: {},
    });
    expect(busy).toContain('never propose one of them again');
    expect(busy).toContain('- 020 CSV export');
    expect(told).not.toContain('never propose one of them again');
    // Dropped once, or already online: the plan may still list it (076, seen on the live trial).
    const dropped = reviewerPrompt({
      spec,
      verdict: null,
      dropped: ['009 Put online'],
      points: [],
      next: 'propose',
      files: {},
    });
    expect(dropped).toContain('even when the plan still lists it');
    expect(dropped).toContain('- 009 Put online');
    expect(told).toContain('a button of Pono that the person presses, never a spec');
    const signal = reviewerPrompt({ spec, verdict: null, points: [], next: 'signal', files: {} });
    expect(signal).toContain('"next" is null');
    expect(signal).toContain('Verifier: no verdict');
  });

  it('reads the answer, keeps it bounded, and refuses what cannot be read', () => {
    const answer = readReview(
      'Here it is: {"summary": " Both hold. ", "lessons": ["Keep credits.", 3, ""], "planChanges": [], "next": {"title": "Contact", "request": "A contact page", "criteria": ["Address shows"], "tasks": ["Page"]}} done',
    );
    expect(answer).toEqual({
      summary: 'Both hold.',
      lessons: ['Keep credits.'],
      planChanges: [],
      next: {
        title: 'Contact',
        request: 'A contact page',
        criteria: ['Address shows'],
        tasks: ['Page'],
      },
    });
    // A next spec without criteria is not a spec: the review stays, nothing is proposed.
    expect(
      readReview('{"summary": "Ok.", "next": {"title": "X", "request": "Y", "criteria": []}}')
        ?.next,
    ).toBeNull();
    expect(readReview('{"summary": "Ok.", "next": null}')).toMatchObject({
      next: null,
      lessons: [],
    });
    expect(readReview('no json')).toBeNull();
    expect(readReview('{"lessons": ["a"]}')).toBeNull();
    expect(readReview('{"summary": "x",')).toBeNull();
    expect(readReview(`{"summary": "${'s'.repeat(5000)}"}`)!.summary).toHaveLength(1200);
  });
});

describe('the pages a delivery touched (020)', () => {
  it('keeps the site pages, as preview paths, six at most', async () => {
    const { changedPages } = await import('./domain.ts');
    expect(
      changedPages([
        'index.html',
        'contact.html',
        'blog/index.html',
        'specs/004-x/spec.md',
        'specs/004-x/preview.html',
        'style.css',
        'contact.html',
      ]),
    ).toEqual(['/', '/contact.html', '/blog/']);
    expect(changedPages(Array.from({ length: 9 }, (_, i) => `p${i}.html`))).toHaveLength(6);
  });
});

describe('the next spec of a review (036)', () => {
  it('is one the agent can finish alone (found in the real run of 035)', () => {
    const spec = { number: '001', title: 'A', request: 'A', criteria: ['x'] };
    const input = { spec, verdict: null, points: [], files: {} };
    expect(reviewerPrompt({ ...input, next: 'propose' })).toContain('without asking the person');
    expect(reviewerPrompt({ ...input, next: 'signal' })).not.toContain('without asking the person');
  });
});

describe('what the review may propose (035: C3)', () => {
  it('needs both the method and the person: each can only tighten', () => {
    expect(reviewNext('propose')).toBe('propose');
    expect(reviewNext('propose', true)).toBe('propose');
    expect(reviewNext('propose', false)).toBe('signal');
    expect(reviewNext('signal', true)).toBe('signal');
    expect(reviewNext('signal', false)).toBe('signal');
  });
});
