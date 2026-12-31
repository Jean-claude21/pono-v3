import { isArrival } from './domain.ts';

/** Called once by `src/router.tsx`. Nothing is kept in the browser, and nothing of the page is sent. */
export function countArrival(): void {
  if (typeof window === 'undefined') return;
  const asked = navigator as Navigator & { globalPrivacyControl?: boolean };
  if (asked.globalPrivacyControl === true || navigator.doNotTrack === '1' || navigator.webdriver)
    return;
  const [entry] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
  if (
    isArrival({
      navigation: entry?.type ?? 'navigate',
      referrer: document.referrer,
      host: location.host,
    })
  )
    void fetch('/api/arrival', { method: 'POST', keepalive: true, credentials: 'omit' }).catch(
      () => undefined,
    );
}
