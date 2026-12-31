import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { isArrival, isRobot } from '../src/features/visits/domain.ts';
import { rateOf } from '../src/features/visits/figures.ts';
import { addVisit, countVisits } from '../src/features/visits/store.ts';
import { testDb } from '../src/platform/db.ts';

describe('visits', () => {
  it('counts an arrival, neither a reload nor a page opened from the site', () => {
    const page = { navigation: 'navigate', referrer: '', host: 'shop.test' };
    expect(isArrival(page)).toBe(true);
    expect(isArrival({ ...page, referrer: 'https://search.test/' })).toBe(true);
    expect(isArrival({ ...page, referrer: 'https://shop.test/a' })).toBe(false);
    expect(isArrival({ ...page, navigation: 'reload' })).toBe(false);
    expect(isArrival({ ...page, navigation: 'back_forward' })).toBe(false);
  });

  it('leaves out the robots that say their name', () => {
    expect(isRobot('Mozilla/5.0 (compatible; Googlebot/2.1)')).toBe(true);
    expect(isRobot(null)).toBe(true);
    expect(isRobot('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140.0 Safari/537.36')).toBe(
      false,
    );
  });

  it('gives no rate without a visit', () => {
    expect([rateOf(3, 100), rateOf(3, 0), rateOf(3, null), rateOf(5, 2)]).toEqual([
      0.03,
      null,
      null,
      1,
    ]);
  });
});

describe.skipIf(!process.env.TEST_DATABASE_URL)('visits, on a real Postgres', () => {
  let db: Awaited<ReturnType<typeof testDb>>;
  beforeAll(async () => {
    db = await testDb();
  });
  afterAll(async () => {
    await db?.drop();
  });

  it('keeps one total per hour, and says null before it counted', async () => {
    const at = (hour: string) => new Date(`2026-12-31T${hour}:00Z`);
    await Promise.all([addVisit(db!, at('10:05')), addVisit(db!, at('10:55'))]);
    await addVisit(db!, at('11:00'));
    const rows = await db!.query('select * from visit_hours');
    expect(rows).toHaveLength(2);
    expect(Object.keys(rows[0]!).sort()).toEqual(['hour', 'visits']);
    expect(await countVisits(db!, { from: at('10:00'), to: at('11:00') })).toBe(2);
    expect(await countVisits(db!, { from: at('12:00'), to: at('13:00') })).toBe(0);
    expect(await countVisits(db!, { from: at('08:00'), to: at('09:00') })).toBeNull();
  });
});
