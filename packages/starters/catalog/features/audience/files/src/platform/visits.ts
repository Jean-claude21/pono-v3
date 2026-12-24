/**
 * The visits of the live site (ready feature « audience »), told by the browser to the person's own Umami
 * or PostHog. No cookie, no storage, no library: the page, where the visitor comes from, the language and
 * the size of the screen; never the parameters of an address.
 */
export interface VisitsTo {
  kind: 'umami' | 'posthog';
  url: string;
  /** The website at Umami, the project's public key at PostHog. */
  id: string;
  /** PostHog: which application, when several share a project. */
  site: string;
}

export interface Visit {
  path: string;
  /** The site the visitor comes from, its name only; empty for a page after the first. */
  from: string;
  host: string;
  language: string;
  screen: string;
  timezone: string;
  agent: string;
}

/** Where to tell the visits, read from `VISITS_TO`; null when there is nowhere. */
export function visitsTo(raw: string | undefined): VisitsTo | null {
  const [kind, url, id, site = ''] = (raw ?? '').trim().split(/\s+/);
  if ((kind !== 'umami' && kind !== 'posthog') || !id || !url?.startsWith('https://')) return null;
  return { kind, url, id, site };
}

/** What each tool expects for one page seen. */
export function visitTo(to: VisitsTo, visit: Visit): unknown {
  if (to.kind === 'umami')
    return {
      type: 'event',
      payload: {
        website: to.id,
        hostname: visit.host,
        url: visit.path,
        referrer: visit.from,
        language: visit.language,
        screen: visit.screen,
      },
    };
  return {
    api_key: to.id,
    event: '$pageview',
    // PostHog counts without a cookie the events that carry these two.
    distinct_id: '$posthog_cookieless',
    timestamp: new Date().toISOString(),
    properties: {
      $cookieless_mode: true,
      $process_person_profile: false,
      $raw_user_agent: visit.agent,
      $timezone: visit.timezone,
      $host: visit.host,
      $pathname: visit.path,
      $current_url: `https://${visit.host}${visit.path}`,
      $referrer: visit.from || '$direct',
      $referring_domain: visit.from ? new URL(visit.from).host : '$direct',
      $browser_language: visit.language,
      pono_site: to.site,
    },
  };
}

/** The other site a visitor comes from, without the page they were on. */
export function cameFrom(referrer: string, host: string): string {
  if (!URL.canParse(referrer)) return '';
  const { origin, host: other } = new URL(referrer);
  return other === host || origin === 'null' ? '' : `${origin}/`;
}

/** Who asks not to be followed is not counted, nor a driven browser: Pono's captures, tests, robots. */
const uncounted = () => {
  const asked = navigator as Navigator & { globalPrivacyControl?: boolean };
  return asked.globalPrivacyControl === true || navigator.doNotTrack === '1' || navigator.webdriver;
};

/** Called once by `src/router.tsx`: the first page, then each page the router shows. */
export function countVisits(router: {
  subscribe(event: 'onResolved', then: () => void): unknown;
}): void {
  if (typeof window === 'undefined' || uncounted()) return;
  const where: Promise<VisitsTo | null> = fetch('/api/visits')
    .then((answer) => (answer.status === 200 ? (answer.json() as Promise<VisitsTo>) : null))
    .catch(() => null);
  let last: string | null = null;
  const seen = () => {
    const path = location.pathname;
    if (path === last) return;
    const visit: Visit = {
      path,
      from: last === null ? cameFrom(document.referrer, location.host) : '',
      host: location.host,
      language: navigator.language,
      screen: `${screen.width}x${screen.height}`,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      agent: navigator.userAgent,
    };
    last = path;
    void where
      .then(
        (to) =>
          to &&
          fetch(to.url, {
            method: 'POST',
            keepalive: true,
            credentials: 'omit',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify(visitTo(to, visit)),
          }),
      )
      .catch(() => undefined);
  };
  seen();
  router.subscribe('onResolved', seen);
}
