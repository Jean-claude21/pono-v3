/** What a sign-in yields; the same shape as the accounts feature's Identity. */
export interface GithubIdentity {
  provider: 'github';
  subject: string;
  login: string;
  name: string | null;
  email: string | null;
}

export type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

const AUTHORIZE = 'https://github.com/login/oauth/authorize';
const TOKEN = 'https://github.com/login/oauth/access_token';
const API = 'https://api.github.com';

/**
 * Sign-in with GitHub (an OAuth app, or a GitHub App's user authorization). Only the identity is
 * read: the access token is dropped once the profile and primary e-mail are known.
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
      const token = (await tokenResponse.json()) as { access_token?: string; error?: string };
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
      };
    },
  };
}
