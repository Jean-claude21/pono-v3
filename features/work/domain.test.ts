import { describe, expect, it } from 'vitest';
import {
  agentEnvironment,
  isModelPath,
  networkAllowList,
  PassShape,
  prepareCommand,
  sandboxName,
  stateFromHost,
} from './domain.ts';

describe('network allow list (C1)', () => {
  it('holds the relay host and the package registries, nothing else', () => {
    expect(networkAllowList('https://pono.example/relay/model')).toEqual([
      'pono.example',
      'registry.npmjs.org',
    ]);
  });
  it('drops duplicates and capitals', () => {
    expect(networkAllowList('https://Registry.NPMJS.org/x', [' registry.npmjs.org '])).toEqual([
      'registry.npmjs.org',
    ]);
  });
  it('opens nothing but the relay and the registries by default', () => {
    expect(networkAllowList('https://pono.example/relay/model')).toHaveLength(2);
  });
});

describe('agent environment (C2)', () => {
  it('keeps only the listed variables and the agent ones', () => {
    process.env.PONO_SECRETS_KEY_TEST = 'server-only';
    const env = agentEnvironment(
      { home: '/home/agent', path: '/usr/bin' },
      { AGENT_TOKEN: 'pono-pass-x', AGENT_URL: 'https://pono.example/relay/model' },
    );
    expect(Object.keys(env).sort()).toEqual(['AGENT_TOKEN', 'AGENT_URL', 'HOME', 'LANG', 'PATH']);
    expect(JSON.stringify(env)).not.toContain('server-only');
  });
});

describe('model paths', () => {
  it('relays model calls only', () => {
    expect(isModelPath('/v1/messages')).toBe(true);
    expect(isModelPath('/v1/messages/count_tokens')).toBe(true);
    expect(isModelPath('/v1/files')).toBe(false);
    expect(isModelPath('/v1/messages/../files')).toBe(false);
    expect(isModelPath('/api/oauth/profile')).toBe(false);
  });
});

describe('passes, names, states', () => {
  it('recognises a pass by its shape', () => {
    expect(PassShape.safeParse(`pono-pass-${'A'.repeat(43)}`).success).toBe(true);
    expect(PassShape.safeParse('sk-ant-oat01-abc').success).toBe(false);
  });
  it('names a sandbox readably within 64 characters', () => {
    const name = sandboxName('a'.repeat(80), '1234abcd-0000-0000-0000-000000000000');
    expect(name.length).toBeLessThanOrEqual(64);
    expect(name).toMatch(/^pono-a+-1234ab$/);
  });
  it('maps host statuses to what the person sees', () => {
    expect(stateFromHost('sleeping')).toBe('paused');
    expect(stateFromHost('running')).toBe('running');
    expect(stateFromHost('failed')).toBe('failed');
  });
  it('builds the environment with pinned packages and a ready mark', () => {
    const command = prepareCommand(['adapter@1.2.3']);
    expect(command).toContain('--save-exact adapter@1.2.3');
    expect(command.endsWith('echo pono-ready')).toBe(true);
  });
});
