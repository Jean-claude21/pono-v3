import { describe, expect, it } from 'vitest';
import { INSTRUCTIONS, specLine, type SpecView } from './domain.ts';

const base: SpecView = {
  number: '004',
  title: 'Real images',
  state: 'on_staging',
  gate: null,
  prNumber: 7,
  prUrl: 'https://code.test/pr/7',
  failure: null,
};

describe('the review in the chat (019: C7)', () => {
  it('says the review and the next spec proposed, never the stale verdict', () => {
    const line = specLine({
      ...base,
      verdict: { state: 'done', items: [{ criterion: 1, verdict: 'pass', reason: 'ok' }] },
      review: {
        state: 'done',
        summary: 'Both criteria hold.',
        lessons: ['Keep credits.'],
        planChanges: ['Contact before gallery.'],
        next: { number: '005', title: 'Contact' },
      },
    });
    expect(line).toContain('review: Both criteria hold.');
    expect(line).toContain('plan changes: Contact before gallery.');
    expect(line).toContain('lessons: Keep credits.');
    expect(line).toContain("next spec proposed: 005 « Contact », waiting for the person's « yes »");
    expect(line).not.toContain('separate verifier');
    expect(
      specLine({
        ...base,
        review: { state: 'running', summary: null, lessons: [], planChanges: [], next: null },
      }),
    ).toContain('being written');
    expect(
      specLine({
        ...base,
        review: { state: 'unreadable', summary: null, lessons: [], planChanges: [], next: null },
      }),
    ).toContain('could not be read');
  });

  it('marks a spec proposed by the review, and tells the assistant to wait for « yes »', () => {
    expect(
      specLine({
        ...base,
        number: '005',
        state: 'proposed',
        gate: 'validate',
        proposedBy: 'review',
      }),
    ).toContain('(proposed by the review of the spec before)');
    expect(INSTRUCTIONS).toContain('The review never validates anything.');
  });
});

describe('a refused push in the chat (023b)', () => {
  it('says why Pono refused, never a value', () => {
    const stuck: SpecView = { ...base, state: 'in_progress', gate: 'stuck' };
    expect(specLine(stuck)).toContain('the last work pushed nothing');
    const line = specLine({
      ...stuck,
      lastWork: {
        delivery: {
          state: 'refused',
          refusals: [{ rule: 'secret', path: 'tests/db.test.ts', kind: 'database_url' }],
        },
      },
    });
    expect(line).toContain(
      'Pono refused to push the last work: a secret (database_url) in tests/db.test.ts.',
    );
    expect(line).toContain('« change »');
  });
});
