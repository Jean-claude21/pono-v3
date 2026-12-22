/** What a sign-in yields; the same shape as the accounts feature's Identity and Grant. */
export interface GithubIdentity {
  provider: 'github';
  subject: string;
  login: string;
  name: string | null;
  email: string | null;
  grant: GithubGrant;
}

/** A GitHub App user authorization: an access token (8 hours) and its refresh token (6 months). */
export interface GithubGrant {
  accessToken: string;
  accessExpiresAt: Date | null;
  refreshToken: string | null;
  refreshExpiresAt: Date | null;
}

interface TokenResponse {
  access_token?: string;
  expires_in?: number;
  refresh_token?: string;
  refresh_token_expires_in?: number;
  error?: string;
}

function toGrant(token: TokenResponse, now: number): GithubGrant {
  const at = (seconds: number | undefined) => (seconds ? new Date(now + seconds * 1000) : null);
  return {
    accessToken: token.access_token!,
    accessExpiresAt: at(token.expires_in),
    refreshToken: token.refresh_token ?? null,
    refreshExpiresAt: at(token.refresh_token_expires_in),
  };
}

export type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

const AUTHORIZE = 'https://github.com/login/oauth/authorize';
const TOKEN = 'https://github.com/login/oauth/access_token';
const API = 'https://api.github.com';

/**
 * Sign-in with GitHub (a GitHub App's user authorization). Yields the identity and the grant, which
 * Pono keeps sealed to create repositories in the person's account (D-015).
 */
export function githubIdentity(options: { clientId: string; clientSecret: string; fetch?: Fetch }) {
  const http = options.fetch ?? ((input, init) => fetch(input, init));
  return {
    id: 'github',
    authorizeUrl(state: string, redirectUri: string, loginHint?: string): string {
      const url = new URL(AUTHORIZE);
      url.searchParams.set('client_id', options.clientId);
      url.searchParams.set('redirect_uri', redirectUri);
      url.searchParams.set('state', state);
      // A GitHub App ignores the scope and uses its own permissions.
      url.searchParams.set('scope', 'read:user user:email');
      url.searchParams.set('allow_signup', 'true');
      if (loginHint) url.searchParams.set('login', loginHint);
      return url.toString();
    },
    async exchange(code: string, redirectUri: string): Promise<GithubIdentity> {
      const tokenResponse = await http(TOKEN, {
        method: 'POST',
        headers: { accept: 'application/json', 'content-type': 'application/json' },
        body: JSON.stringify({
          client_id: options.clientId,
          client_secret: options.clientSecret,
          code,
          redirect_uri: redirectUri,
        }),
      });
      const token = (await tokenResponse.json()) as TokenResponse;
      if (!token.access_token)
        throw new Error(`GitHub refused the code: ${token.error ?? 'no token'}`);
      const headers = {
        accept: 'application/vnd.github+json',
        authorization: `Bearer ${token.access_token}`,
        'user-agent': 'pono',
      };
      const userResponse = await http(`${API}/user`, { headers });
      if (!userResponse.ok) throw new Error(`GitHub user lookup failed: ${userResponse.status}`);
      const user = (await userResponse.json()) as {
        id: number;
        login: string;
        name: string | null;
        email: string | null;
      };
      let email = user.email;
      if (!email) {
        // The public profile may hide it; the primary verified address is in /user/emails.
        const emailsResponse = await http(`${API}/user/emails`, { headers });
        if (emailsResponse.ok) {
          const emails = (await emailsResponse.json()) as {
            email: string;
            primary: boolean;
            verified: boolean;
          }[];
          email = emails.find((e) => e.primary && e.verified)?.email ?? null;
        }
      }
      return {
        provider: 'github',
        subject: String(user.id),
        login: user.login,
        name: user.name,
        email,
        grant: toGrant(token, Date.now()),
      };
    },
    async refresh(refreshToken: string): Promise<GithubGrant> {
      const response = await http(TOKEN, {
        method: 'POST',
        headers: { accept: 'application/json', 'content-type': 'application/json' },
        body: JSON.stringify({
          client_id: options.clientId,
          client_secret: options.clientSecret,
          grant_type: 'refresh_token',
          refresh_token: refreshToken,
        }),
      });
      const token = (await response.json()) as TokenResponse;
      if (!token.access_token)
        throw new Error(`GitHub refused the refresh: ${token.error ?? 'no token'}`);
      return toGrant(token, Date.now());
    },
  };
}

export { githubRepositories, GithubRepositoryError } from './repositories.ts';
export { githubApp } from './app.ts';
export { publicArchives } from './archives.ts';
