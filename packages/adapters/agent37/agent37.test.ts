import { describe, expect, it } from 'vitest';
import { agent37Sandboxes, hostStatus } from './index.ts';

describe('sandbox host adapter', () => {
  it("maps the host's statuses", () => {
    expect(hostStatus('starting')).toBe('running');
    expect(hostStatus('sleeping')).toBe('sleeping');
    expect(hostStatus('stopping')).toBe('stopped');
    expect(hostStatus('weird')).toBe('failed');
  });

  it('creates in Europe with auto sleep and a cap; errors keep no host message', async () => {
    const bodies: unknown[] = [];
    const host = agent37Sandboxes({
      apiKey: 'k',
      monthlyCapMicros: 10_000_000,
      fetch: async (url, init) => {
        if (url.endsWith('/instances') && init?.method === 'POST') {
          bodies.push(JSON.parse(String(init.body)));
          return new Response('{"id":"i1","status":"provisioning"}', { status: 201 });
        }
        return new Response('{"error":"secret echo"}', { status: 500 });
      },
    });
    expect(
      await host.create({ name: 'pono-x', metadata: { project: 'p' }, idleMinutes: 15 }),
    ).toEqual({
      externalId: 'i1',
      status: 'provisioning',
      region: 'eu',
    });
    expect(bodies[0]).toMatchObject({
      template: 'agent37-base',
      type: 'vm',
      region: 'eu',
      auto_sleep: true,
      idle_timeout_seconds: 900,
      budget: { monthly_cap_micros: 10_000_000 },
    });
    await expect(host.wake('i1')).rejects.toThrow(
      /^sandbox host POST \/instances\/i1\/start: 500$/,
    );
  });

  it('reads an unknown sandbox as gone', async () => {
    const host = agent37Sandboxes({
      apiKey: 'k',
      monthlyCapMicros: 1,
      fetch: async () => new Response('{}', { status: 404 }),
    });
    expect(await host.status('nope')).toBeNull();
    await expect(host.destroy('nope')).resolves.toBeUndefined();
  });
});
