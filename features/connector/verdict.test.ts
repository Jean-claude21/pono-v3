import { describe, expect, it } from 'vitest';
import { specLine, verdictText } from './domain.ts';

describe('what the assistant reads of a review (018: C7)', () => {
  const spec = {
    number: '004',
    title: 'Menu',
    state: 'to_review',
    gate: 'review',
    prNumber: 4,
    prUrl: 'https://code.test/pr/4',
    failure: null,
  };

  it('says the verdict as an opinion, criterion by criterion', () => {
    const line = specLine({
      ...spec,
      verdict: {
        state: 'done',
        items: [
          { criterion: 1, verdict: 'pass', reason: 'Prices show.' },
          { criterion: 2, verdict: 'fail', reason: 'Overflows on a phone.' },
        ],
      },
    });
    expect(line).toContain('separate verifier (an opinion, the person decides)');
    expect(line).toContain('criterion 2 fail (Overflows on a phone.)');
    expect(verdictText({ state: 'running', items: [] })).toMatch(/looking at the captures/);
  });

  it('says a CI still red in words, not as a code', () => {
    expect(specLine({ ...spec, failure: 'ci_red' })).toContain('the CI is still red');
  });
});
