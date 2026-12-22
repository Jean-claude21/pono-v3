import { describe, expect, it } from 'vitest';
import { serveZone, zone, zoneOf } from './zone.ts';

describe('the time zone of the pages (036)', () => {
  it('comes from the cookie when it is a real one, else UTC', () => {
    expect(zoneOf('a=1; pono_zone=Europe%2FParis; b=2')).toBe('Europe/Paris');
    for (const wrong of [
      null,
      '',
      'pono_zone=',
      'pono_zone=Nowhere',
      'pono_zone=%E0%A4%A',
      'x_pono_zone=UTC',
    ])
      expect(zoneOf(wrong)).toBeUndefined();
    serveZone(() => zoneOf('pono_zone=Asia/Tokyo'));
    expect(zone()).toBe('Asia/Tokyo');
    serveZone(() => undefined);
    expect(zone()).toBe('UTC');
  });
});
