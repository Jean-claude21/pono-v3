/** The errors of the browser (ready feature « errors »), told to the application's own server. */

/** Extensions, cut networks and blocked scripts: nothing the application can repair. */
const NOISE =
  /^Script error|ResizeObserver loop|Failed to fetch|Load failed|NetworkError|AbortError|extension:\/\//i;

export function tellFromBrowser(error: unknown): void {
  if (typeof window === 'undefined') return;
  const { message, stack } = (error ?? {}) as { message?: string; stack?: string };
  const said = message || String(error);
  if (NOISE.test(said) || NOISE.test(stack ?? '')) return;
  void fetch('/api/errors', {
    method: 'POST',
    keepalive: true,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ message: said, stack: stack ?? '', path: location.pathname }),
  }).catch(() => undefined);
}

let watching = false;
/** Called once by `src/router.tsx`. */
export function watchBrowser(): void {
  if (typeof window === 'undefined' || watching) return;
  watching = true;
  window.addEventListener('error', (event) => tellFromBrowser(event.error ?? event.message));
  window.addEventListener('unhandledrejection', (event) => tellFromBrowser(event.reason));
}
