import { describe, expect, it } from 'vitest';
import { anchorOf, placeOf } from './places.ts';

describe('the addresses of the eight former tabs (071, C2)', () => {
  it.each([
    [{ tab: 'overview' }, { tab: 'goal' }],
    [{ tab: 'improve' }, { tab: 'goal' }],
    [
      { tab: 'improve', view: 'figures' },
      { tab: 'goal', view: 'figures' },
    ],
    [{ tab: 'plan' }, { tab: 'work', view: 'phases' }],
    [
      { tab: 'plan', view: 'calendar' },
      { tab: 'work', view: 'calendar' },
    ],
    [{ tab: 'plan', view: 'board' }, { tab: 'work' }],
    [{ tab: 'specs' }, { tab: 'work' }],
    [
      { tab: 'specs', view: 'works' },
      { tab: 'work', view: 'works' },
    ],
    [{ tab: 'publish' }, { tab: 'app' }],
    [{ tab: 'factory' }, { tab: 'settings', view: 'factory' }],
    [
      { tab: 'factory', view: 'figure' },
      { tab: 'settings', view: 'figure' },
    ],
    [
      { tab: 'tools', view: 'map' },
      { tab: 'tools', view: 'map' },
    ],
    [{ tab: 'settings' }, { tab: 'settings' }],
    [{}, {}],
  ])('%o leads to %o', (before, now) => {
    expect(placeOf(before)).toEqual(now);
  });

  it('keeps the anchors of older links', () => {
    expect(anchorOf('#secrets')).toEqual({ tab: 'tools', view: 'secrets' });
    expect(anchorOf('#measures')).toEqual({ tab: 'goal', view: 'figures' });
    expect(anchorOf('#checks')).toEqual({ tab: 'settings', view: 'factory' });
    expect(anchorOf('#nothing')).toBeUndefined();
  });
});
