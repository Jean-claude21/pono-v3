import { describe, expect, it } from 'vitest';
import { neonSnapshots } from './snapshots.ts';

/** The host in memory, as it answered on 23 December 2026: one snapshot at most. */
function host(limit = 1) {
  const calls: string[] = [];
  const state = {
    main: 'br-main',
    others: [] as string[],
    snapshots: [] as { id: string; name: string }[],
  };
  let count = 0;
  const snapshots = neonSnapshots({
    apiKey: 'k',
    pause: async () => undefined,
    fetch: async (url, init) => {
      const method = init?.method ?? 'GET';
      const path = url.replace('https://console.neon.tech/api/v2/projects/db', '');
      calls.push(`${method} ${path}`);
      if (path === '/branches')
        return Response.json({
          branches: [{ id: state.main, default: true }, ...state.others.map((id) => ({ id }))],
        });
      if (path === '/snapshots') return Response.json({ snapshots: state.snapshots });
      if (path.startsWith('/operations/'))
        return Response.json({ operation: { status: 'finished' } });
      if (method === 'POST' && path.includes('/snapshot?')) {
        if (state.snapshots.length >= limit)
          return Response.json({ message: 'snapshots limit exceeded' }, { status: 422 });
        const id = `snap-${(count += 1)}`;
        state.snapshots.push({ id, name: new URL(url).searchParams.get('name')! });
        return Response.json({
          snapshot: { id, created_at: '2026-12-23T10:00:00Z' },
          operations: [{ id: 'op' }],
        });
      }
      if (path.endsWith('/restore')) {
        state.others.push(state.main);
        state.main = 'br-new';
        return Response.json({ operations: [{ id: 'op' }] });
      }
      if (method === 'DELETE') {
        const id = path.split('/').pop()!;
        const known = state.snapshots.some((s) => s.id === id) || state.others.includes(id);
        state.snapshots = state.snapshots.filter((s) => s.id !== id);
        state.others = state.others.filter((s) => s !== id);
        return Response.json({}, { status: known ? 200 : 404 });
      }
      return Response.json({}, { status: 500 });
    },
  });
  return { snapshots, state, calls };
}

describe('the copy of a production database (026: C5, C8)', () => {
  it('replaces the copy before when only one is allowed, and keeps it when the new one fails', async () => {
    const { snapshots, state } = host();
    const first = await snapshots.take('db', 'r1');
    expect(first).toEqual({ id: 'snap-1', at: new Date('2026-12-23T10:00:00Z') });
    await snapshots.take('db', 'r2');
    expect(state.snapshots.map((s) => s.id)).toEqual(['snap-2']);
    // Full with a copy the person made: refused, and theirs stays.
    state.snapshots = [{ id: 'hers', name: 'before the sale' }];
    await expect(snapshots.take('db', 'r3')).rejects.toMatchObject({
      code: 'release_database_failed',
    });
    await snapshots.clear('db');
    expect(state.snapshots.map((s) => s.id)).toEqual(['hers']);
  });

  it('removes the copy before only once the new one exists, when several are allowed', async () => {
    const { snapshots, state, calls } = host(5);
    await snapshots.take('db', 'r1');
    calls.length = 0;
    await snapshots.take('db', 'r2');
    expect(state.snapshots.map((s) => s.id)).toEqual(['snap-2']);
    expect(calls.findIndex((c) => c.startsWith('DELETE'))).toBeGreaterThan(
      calls.findIndex((c) => c.startsWith('POST')),
    );
  });

  it('restores in place, says what is kept, and never removes the main branch', async () => {
    const { snapshots, state } = host();
    const { id } = await snapshots.take('db', 'r1');
    expect(await snapshots.restore('db', id)).toEqual({ kept: 'br-main' });
    await snapshots.forget('db', state.main);
    expect(state.main).toBe('br-new');
    await snapshots.forget('db', 'br-main');
    await snapshots.forget('db', 'br-main');
    expect(state.others).toEqual([]);
  });
});
