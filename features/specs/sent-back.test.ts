import { describe, expect, it } from 'vitest';
import { createFollowers } from '@pono/platform';
import { sentBack } from './domain-passes.ts';

describe('a spec sent back to its agent (076)', () => {
  const at = '2027-01-04T10:00:00.000Z';
  const now = Date.parse(at);
  const before = new Date(now - 60_000);

  it('waits for nobody while the new work begins', () => {
    expect(sentBack({ ended: 'correct', at }, before, now + 20_000)).toBe(true);
  });

  it('waits for the person once the new work ended, when it never began, or when the loop stopped', () => {
    expect(sentBack({ ended: 'correct', at }, new Date(now + 5_000), now + 20_000)).toBe(false);
    expect(sentBack({ ended: 'correct', at }, before, now + 3 * 60_000)).toBe(false);
    expect(sentBack({ ended: 'stalled', at }, before, now + 20_000)).toBe(false);
    expect(sentBack(undefined, before, now)).toBe(false);
  });

  it('tells only who looks at this spec, until they leave', () => {
    const { follow, moved } = createFollowers();
    let told = 0;
    const leave = follow('one', () => (told += 1));
    moved('two');
    expect(told).toBe(0);
    moved('one');
    expect(told).toBe(1);
    leave();
    moved('one');
    expect(told).toBe(1);
  });
});
