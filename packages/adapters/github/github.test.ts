import { describe, expect, it } from 'vitest';
import { githubIdentity, type Fetch } from './index.ts';

function fakeGithub(answers: Record<string, unknown>): { fetch: Fetch; calls: string[] } {
  const calls: string[] = [];
  return {
    calls,
    fetch: async (input) => {
      calls.push(input);
      const body = answers[input];
      return new Response(JSON.stringify(body ?? {}), { status: body === undefined ? 404 : 200 });
    },
  };
}

describe('githubIdentity', () => {
  it('builds the authorize address with state and return address', () => {
    const url = new URL(
      githubIdentity({ clientId: 'cid', clientSecret: 's' }).authorizeUrl('st', 'https://p/cb'),
    );
    expect(url.origin + url.pathname).toBe('https://github.com/login/oauth/authorize');
    expect(url.searchParams.get('state')).toBe('st');
    expect(url.searchParams.get('redirect_uri')).toBe('https://p/cb');
  });

  it('reads the profile, then the primary verified e-mail when the profile hides it', async () => {
    const { fetch } = fakeGithub({
      'https://github.com/login/oauth/access_token': {
        access_token: 't',
        expires_in: 28800,
        refresh_token: 'r',
        refresh_token_expires_in: 15811200,
      },
      'https://api.github.com/user': { id: 42, login: 'ada', name: 'Ada', email: null },
      'https://api.github.com/user/emails': [
        { email: 'old@example.com', primary: false, verified: true },
        { email: 'ada@example.com', primary: true, verified: true },
      ],
    });
    const person = await githubIdentity({ clientId: 'c', clientSecret: 's', fetch }).exchange(
      'code',
      'https://p/cb',
    );
    expect(person).toMatchObject({
      provider: 'github',
      subject: '42',
      login: 'ada',
      name: 'Ada',
      email: 'ada@example.com',
      grant: { accessToken: 't', refreshToken: 'r' },
    });
    const hours = (person.grant.accessExpiresAt!.getTime() - Date.now()) / 3_600_000;
    expect(Math.round(hours)).toBe(8);
  });

  it('renews a grant with its refresh token (005 C6)', async () => {
    const { fetch } = fakeGithub({
      'https://github.com/login/oauth/access_token': {
        access_token: 't2',
        expires_in: 28800,
        refresh_token: 'r2',
        refresh_token_expires_in: 15811200,
      },
    });
    const grant = await githubIdentity({ clientId: 'c', clientSecret: 's', fetch }).refresh('r');
    expect(grant).toMatchObject({ accessToken: 't2', refreshToken: 'r2' });
  });

  it('fails when GitHub refuses the code', async () => {
    const { fetch } = fakeGithub({
      'https://github.com/login/oauth/access_token': { error: 'bad_verification_code' },
    });
    await expect(
      githubIdentity({ clientId: 'c', clientSecret: 's', fetch }).exchange('x', 'https://p/cb'),
    ).rejects.toThrow(/bad_verification_code/);
  });
});
