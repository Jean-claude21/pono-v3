import { describe, expect, it } from 'vitest';
import { shownWork } from './shown.ts';

const work = (id: string, _state: string, delivery: string | null) => ({
  id,
  delivery: delivery ? { state: delivery } : null,
});

describe('the work whose pictures are shown (076)', () => {
  it('goes back to what was built when the last one had nothing to change', () => {
    expect(shownWork([])).toBeNull();
    expect(shownWork([work('b', 'done', 'pushed'), work('a', 'done', 'pushed')])).toBe('b');
    expect(shownWork([work('b', 'done', 'nothing'), work('a', 'done', 'pushed')])).toBe('a');
    expect(shownWork([work('b', 'running', null), work('a', 'done', 'pushed')])).toBe('b');
    expect(shownWork([work('b', 'failed', null), work('a', 'done', 'pushed')])).toBe('b');
    expect(shownWork([work('a', 'done', 'nothing')])).toBe('a');
  });
});
