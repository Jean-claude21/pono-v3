/**
 * Signs anyone in under the login they type, without a provider (`/auth/sign-in/dev?login=ada`). The composition root only wires
 * it outside production and when PONO_DEV_SIGN_IN=1.
 */
export function devIdentity() {
  return {
    id: 'dev',
    authorizeUrl(state: string, redirectUri: string, loginHint = 'dev'): string {
      const url = new URL(redirectUri);
      url.searchParams.set('state', state);
      url.searchParams.set('code', loginHint);
      return url.pathname + url.search;
    },
    async exchange(code: string) {
      const login = code.trim().toLowerCase();
      if (!/^[a-z0-9-]{1,39}$/.test(login)) throw new Error('invalid dev login');
      return { provider: 'dev', subject: login, login, name: null, email: null };
    },
  };
}
