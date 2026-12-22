/**
 * The time zone every hour of the console is written in (spec 036). The server and the browser must
 * write the same text: the browser keeps its zone in a cookie, the server renders with it and says
 * which one it used on <html data-zone>, and the browser reads it back from there.
 */
export const ZONE_COOKIE = 'pono_zone';

let onServer: (() => string | undefined) | null = null;
/** Called once by the server entry: how to know the zone of the request being rendered. */
export const serveZone = (read: () => string | undefined) => void (onServer = read);

export const zone = (): string =>
  (onServer ? onServer() : document.documentElement.dataset.zone) ?? 'UTC';

/** The zone asked by a request's cookie, if it is a real one. */
export function zoneOf(cookies: string | null): string | undefined {
  const value = cookies?.match(/(?:^|;\s*)pono_zone=([^;]+)/)?.[1];
  if (!value) return undefined;
  try {
    const timeZone = decodeURIComponent(value);
    new Intl.DateTimeFormat('en', { timeZone });
    return timeZone;
  } catch {
    return undefined;
  }
}

/** Keeps the browser's zone for the next page. The first page of a visit is sign-in: no hour on it. */
export const ZONE_BOOT_SCRIPT = `try{var z=Intl.DateTimeFormat().resolvedOptions().timeZone;if(z)document.cookie='${ZONE_COOKIE}='+encodeURIComponent(z)+';path=/;max-age=31536000;samesite=lax'+(location.protocol==='https:'?';secure':'')}catch(e){}`;
