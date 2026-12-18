import type { Grant, Identity } from './domain.ts';

/** A place people sign in with (GitHub in production). Implemented in packages/adapters/. */
export interface IdentityProvider {
  /** Short id used in the routes: /auth/sign-in/<id>. */
  readonly id: string;
  /**
   * Where to send the browser; the provider comes back to `redirectUri` with `code` and `state`.
   * `loginHint` suggests an account (GitHub: the `login` parameter).
   */
  authorizeUrl(state: string, redirectUri: string, loginHint?: string): string;
  /**
   * Trades the code for the person's identity and, when the provider lets Pono act for them, a
   * grant. Throws when the provider refuses.
   */
  exchange(code: string, redirectUri: string): Promise<Identity & { grant?: Grant }>;
  /** Renews an expired grant with its refresh token; the provider may rotate the refresh token. */
  refresh?(refreshToken: string): Promise<Grant>;
}
